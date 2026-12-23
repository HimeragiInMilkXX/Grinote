# Inventory system (resources, MVP 7.5)

Completing tasks gives **items**. Items are fed to the project character for XP, or used for effects. This system replaced the old `resources` / `project_resources` stub (3 placeholder items, flat XP per click).

- **Rules:** pure TypeScript in `src/lib/inventory/` (unit-tested).
- **Numbers:** in `config.ts`.
- **Items:** in `catalog.ts`.
- **Storage:** one jsonb document per project (`project_inventory.state`).
- **Writes:** go through two RPCs, both with an optimistic version check.

## Contents

1. Items
2. Feeding and saturation
3. Loot (what a task gives)
4. Special cases
5. Enhancements and effects
6. Mailbox
7. Data model and write path
8. UI map
9. Test panel
10. **Guide: adding items**
11. **Guide: adding characters**
12. Tuning cheatsheet

---

## 1. Items

Five kinds, 8 of each. The keys are stored in the DB, so **never rename a key**; change the `name` instead.

| Kind | Catalog | Stock? | Notes |
|---|---|---|---|
| Basic food | `FOODS` | quantity | Has a **category** (`FOOD_CATEGORIES`: aquatic, meat, fruit, fungi, vegetable, grain, egg). The character's preference decides its XP. |
| Supplementary ingredient | `INGREDIENTS` | quantity | 10 XP alone. Meant to be cooked with a food. |
| Recipe | `RECIPES` | unlocked / not | Food + ingredient + `bonus` multiplier, with an optional `special`. Cooking uses one of each. |
| Enhancement | `ENHANCEMENTS` | quantity, ≤ `maxHold` | Has a `rarity`, an `effect` and a `discovery`. Unusable until its discovery is found. |
| Discovery | `DISCOVERIES` | found / not | Unlocks one enhancement (1:1). |

Each character has 2 **preferred** foods and 2 **disliked** foods. The other 4 are neutral. Preferences live in the DB columns `characters.preferred_foods` and `characters.disliked_foods`.

## 2. Feeding and saturation

`applyFeed` in `feeding.ts` applies one unit at a time, so a custom quantity of N behaves exactly like N single feeds.

```text
food XP       = foodBaseXp(50) × preferenceMultiplier[pref] × efficiency(category)
recipe XP     = (foodBaseXp × prefMult + ingredientXp(10)) × (1 + bonus) × efficiency(category)
ingredient XP = ingredientXp (no saturation, no preference)
preferenceMultiplier = preferred 1.30 / neutral 1.00 / disliked 0.90
efficiency    = (100 − saturation) %          (saturation 0..80 → efficiency 100%..20%)
```

Each unit is rounded. A recipe is eaten as its food's category.

**Saturation** is tracked per category as `{value, progress}`.

- Each feed adds 1 progress (× the gain reduction from Forest Parfait or Golden Harvest Bread while it lasts).
- Every `saturationFeedsPerStep` (2) progress adds `saturationStep` (+15), up to `saturationMax` (80).
- Every completed task removes 10 from every category.
- Every full hour removes 10 from every category. This is applied lazily on read (`applyHourlyDecay`, anchored at `decayAt`).

**Recipe specials:**
- `happy_reaction`: the character plays the special `flexing` reaction.
- `saturation_gain_reduction {feeds, factor}`: the next N feeds add only `factor` progress.
- `recover_saturation {category, amount}`: lowers that category's saturation after eating.

**Reactions:**
- preferred → `happy`
- neutral or ingredient → `encouraged`
- disliked → `fail`
- happy-reaction recipe → `flexing`

## 3. Loot (`loot.ts`)

`buildTaskLoot` runs inside `awardTaskCompletion` (report confirm). Its result is stored in `records.loot` (`TaskLoot`) and never recomputed. The grants are rolled in this order:

| Source | Rule | Config |
|---|---|---|
| Project streak | Each multiple of 5 crossed (effective streak, before → after this task) gives 1 **undiscovered** discovery. If all are found, it picks any (duplicate rule). | `streakDiscoveryEvery` |
| Project streak | Each multiple of 10 gives 1 enhancement. The rarity is rolled (standard 85% / rare 15%), then it picks among the **discovered** enhancements of that rarity, or any of that rarity. | `streakEnhancementEvery`, `rarityDropRate` |
| Daily task streak (today's completions incl. this one, reset by an abandon) | Every 4th: 1 recipe + 1 ingredient. Every other 2nd: 1 recipe. Both are random among all recipes (duplicate → XP). | `dailyRecipeIngredientEvery`, `dailyRecipeEvery` |
| Performance | 2 basic foods. Each is **preferred** with chance `P_food`, otherwise neutral or disliked. | `lootFoodCount` |
| AI effort | 2 ingredients. Each "fits" with chance `P_ing`. A fitting one is an ingredient of an owned recipe; with no recipes, one that pairs with a food you hold (incl. this task's drops). A miss is random. | `lootIngredientCount`, `noAiIngredientChance` |
| Time | `timeFactor − 1` is added to `state.timeBonus`. Each 5.0 gives a mailbox "pick a recipe or discovery". | `timeBonusPerChoice` |

```text
P_food = (timeFactor × projectStreakFactor × taskStreakFactor × aiFactor) / (product of their maxima)
         (base XP cancels out; the character stage and enhancement boosts are left out) → 0..1
P_ing  = (attempt + seriousness) / (40 + 30)   from the AI rubric; no AI analysis → 0.5
```

The task also consumes its task-XP effects (`consumeTaskEffects`). They enter the reward formula as `effectFactor` (Reward Engine v1.1, `docs/reward-engine.md`). It also removes 10 saturation from every category.

## 4. Special cases (`resolveGrants`)

1. An enhancement without its discovery is stored but can't be used (`added_locked`, shown greyed with a lock).
2. A duplicate discovery becomes its enhancement (`converted_enhancement`).
3. A duplicate recipe becomes the XP that recipe gives, using preference and no saturation (`converted_xp`). The XP is added to the task's XP as `bonusXp` (`breakdown.bonusXp`, `xp_change` includes it).
4. An enhancement over `maxHold` gives a mailbox "pick N basic foods" instead (`overflow`): standard 1, rare 2 (`overflowFoodPicks`).
5. A recipe-or-discovery choice with nothing left to pick becomes "pick 2 foods" (`exhaustedChoiceFoodPicks`).

## 5. Enhancements (`effects.ts`)

| Effect kind | Items | Behaviour | Blocked when |
|---|---|---|---|
| `reset_saturation_one` | Dew of Renewal | The chosen category → 0 | nothing saturated |
| `reset_saturation_all` | Elixir of Renewal | All categories → 0 | nothing saturated |
| `task_xp_boost {bonus, tasks}` | Crystal of Momentum (+10% × 3), Shard of Ascension (+25% × 1) | Next N completed tasks: `effectFactor = 1 + Σ active bonuses` | the same effect is active (no stacking; different effects coexist) |
| `streak_restore {ratio}` | Fragment of Time 50%, Hourglass of Eternity 100% | Adds `max(1, round(lost × ratio))` days on top of the current chain | lost streak < 2, or this break was already restored |
| `preference_shift {from, to, feeds}` | Leaf of Harmony (disliked→neutral), Gem of Affection (neutral→preferred) | The next N **matching** feeds count as `to` | the same effect is active |

Every enhancement also needs its discovery and a stock of at least 1. `enhancementBlock` is shared by the dialog and the server.

**Streak restore model** (`analyzeStreak` in `src/lib/rewards/streaks.ts`):
- The streak is a chain of work days with a completion (non-work days are skipped).
- A break leaves `lost` = the previous chain's effective length (incl. earlier restores), anchored to the last completion before the break (`anchorKey`).
- A restore is stored as `{anchorKey, amount, usedOnKey}` in `state.streakRestores`.
- It counts while the current chain started after that anchor. Once the chain breaks again it's gone, and the new break can be restored once.
- `projects.streak` and the reward use the effective streak.

## 6. Mailbox (`mailbox.ts`, table `reward_mailbox`)

Rewards that need a choice: `pick_food {count}` and `pick_recipe_or_discovery`. Sources are the time bonus, enhancement overflow and the test panel.

- task_complete auto-opens the choices of that task (first visit, after the XP animation). Closing keeps them. While they're pending, `rewardChoicesPendingAtom` holds back the next-action popup, which opens once the choices dialog is closed. A `pick_recipe_or_discovery` item whose pool is empty (everything owned) shows a note and asks for 2 foods instead.
- The character page has the 郵便箱 button with a badge.
- The navbar shows a red dot on the character icon while anything is unclaimed.
- A claim is validated again on the server (`applyClaim`); a double claim → `already_claimed`.

## 7. Data model and write path

Migration `supabase/migrations/20261203000001_inventory_system.sql`:

| Object | Purpose |
|---|---|
| `project_inventory(project_id PK, user_id, state jsonb, version int)` | The inventory (`InventoryState`, `state.ts`). Created by a trigger on `projects` insert; `loadInventory` also creates a missing row. |
| `inventory_events(kind loot/feed/use_enhancement/claim/starter/test, payload, xp, record_id)` | History (履歴 sheet). |
| `reward_mailbox(kind, payload, record_id, claimed_at, claim)` | Choices. |
| RPC `commit_inventory(...)` | Every non-task write: checks `version` (`inventory_conflict`) and, when XP is added, `character_xp` (`xp_conflict`). Writes state, events, mailbox adds, a claim and XP/level in one transaction. Replaces `add_character_xp` (dropped). |
| RPC `complete_task_with_reward(...)` | Recreated with `p_loot`, `p_inventory_state`, `p_expected_inventory_version`, `p_events`, `p_mailbox`. Record, XP, streak, journal **and inventory** in one transaction. |
| `records.loot` | Renamed from `resource_gained` (the old values were nulled). |
| `characters.preferred_foods / disliked_foods / rive_model / rive_stage_levels / thumbnail` | Character data (section 11). |
| `reset_project_progress` | Also empties the inventory, events and mailbox. |

**Trust model.** The RPCs are `security invoker`, so RLS limits every write to the user's own projects. There's no service-role key in the app, which means a signed-in user calling the RPC directly could still write their own inventory or XP. That was already true of `add_character_xp` before.
- RLS blocks the cheap exploits: a mailbox item can only go from unclaimed to claimed (the UPDATE policy refuses `claimed_at = null`), so a reward can't be claimed twice.
- `commit_inventory` takes an optional `p_new_streak`; a streak restore uses it to keep `projects.streak` in step.

Server code:
- `server.ts`: `loadInventory`, `loadStreakStatus`, `loadDailyTaskStreak`, `commitInventoryChange` (read → pure change → RPC, 3 attempts).
- `data.ts`: `loadInventoryView`, `loadInventorySummary` (never throws).
- `actions.ts`: `feedItem`, `consumeEnhancement`, `claimMailboxItem`, `getUnclaimedCount`, `getRecordMailbox`, `getActiveEffects`, `grantStarterPack`.

The starter pack is given once, when the project tutorial is finished: 2 foods (preferred first) + 1 matching ingredient. Since MVP 8.7 the tutorial is off (`TUTORIAL_ENABLED = false`, `src/lib/tutorial/config.ts`), so no starter pack is given; it returns if the flag is switched back on.

## 8. UI map

| Where | What |
|---|---|
| `/project/[id]/character` (`character-training-display.tsx`) | Rive + XP bar (スキップ), streaks, `SaturationStrip`, `ActiveEffects`, food / ingredient / enhancement grids with tooltips, `FeedDialog` → `QuantityDialog`, `EnhancementDialog`, `RecipeBookDialog`, `DiscoveriesDialog`, `HistorySheet`, `MailboxDialog` |
| task_complete | `TaskCompleteRewards` (`TaskLootCard` + pending choices) and the breakdown rows 強化アイテムの効果 / 重複レシピのボーナス |
| journey | per-entry `TaskLootCard` (compact) + アイテム chip; stats card shows the time bonus accumulator; 現在の連続 includes restores |
| dashboard | `dashboard-flame-badge.tsx` (the flame badge shows the project streak; its pop-up has the streak with restores, today's task streak and the next milestones; unclaimed rewards: red dot on the キャラクター navbar icon) |
| tree | `ActiveEffectsBadges` (bottom-left panel) |
| navbar | red dot on キャラクター when the mailbox has items |

Shared components are in `src/components/inventory/`. After any write, bump `inventoryVersionAtom` so the navbar and tree badges reload.

## 9. Test panel (`/test`)

Available when `NODE_ENV !== "production"` or `ENABLE_TEST_PANEL=1`; otherwise 404. The server actions (`src/lib/inventory/test-actions.ts`) check the same gate. Changes are real and logged as `test` events.

- **アイテム:** set any quantity (enhancements may exceed `maxHold` to test overflow).
- **レシピ・発見:** toggle unlocks.
- **満腹度・効果・時間:** set saturation, active effects (remaining count), and the time accumulator. 時計を進める moves `decayAt` back N hours.
- **連続日数:** override the streak (`state.debug.streak = {current, lost}`) to test restores. Only honoured while the panel is enabled. While it's on, real task completions also read the override, so they don't cross milestones.
- **タスク完了シミュレーション:** the same reward + loot code with a seeded RNG. プレビュー is a dry run; 適用する commits it (XP, items, mailbox, effects consumed, no record). It has presets for each milestone.
- **郵便箱・リセット:** add choices, or empty the inventory and the unclaimed mailbox (XP and history stay).

---

## 10. Guide: adding items

The tests check that everything lines up: `src/lib/inventory/catalog.test.ts` checks unique keys, valid references, and that every item has an icon.

### A basic food
1. `catalog.ts` → `FOODS`: `{ key: "snake_case_key", name: "日本語名", nameEn, category, description }`.
   - For a new category, add it to `FOOD_CATEGORIES` (name and emoji icon). Saturation for it is created automatically (`parseInventoryState` fills missing categories).
2. `scripts/items/glyphs.mjs` → `FOOD_GLYPHS[key]`: SVG content for a 100×100 box. Use unique gradient ids; they're scoped automatically.
3. `npm run items:icons` writes `public/items/foods/<key>.png`. Add `--keep-existing` to render only missing icons.
4. Optional: make it a character preference (section 11) and give it a recipe.
5. `npm test`.

### A supplementary ingredient
Same as a food, with `INGREDIENTS` / `INGREDIENT_GLYPHS` and no category. It only matters once a recipe uses it.

### A recipe
1. `RECIPES`: `{ key, name, nameEn, food, ingredient, bonus: 0.25, special?, description }`.
   - `special` is one of `{kind:"happy_reaction"}`, `{kind:"saturation_gain_reduction", feeds, factor}` or `{kind:"recover_saturation", category, amount}`.
   - A **new kind of special** needs code in `applyFeed` (`feeding.ts`), a description in the recipe book (`book-dialogs.tsx`), and a test.
2. No glyph needed: the icon is composed (plate + food + ingredient badge). Run `npm run items:icons`.

### An enhancement + its discovery (always together)
1. `ENHANCEMENTS`: `{ key, name, nameEn, rarity: "standard" | "rare", discovery: "<discovery key>", maxHold, effect, description }`.
2. `DISCOVERIES`: `{ key, name, nameEn, enhancement: "<enhancement key>", description }`.
3. `ENHANCEMENT_GLYPHS[key]` in `glyphs.mjs`. The discovery icon is composed (book + enhancement). Run `npm run items:icons`.
4. Reusing an existing `effect.kind` needs no code.
5. A **new effect kind** needs:
   - the type in `EnhancementEffect` (`catalog.ts`)
   - `enhancementBlock` and `applyEnhancement` in `effects.ts`, plus `activeEffects` if it lasts
   - the hook where it acts: `consumeTaskEffects` for tasks, `applyFeed` for feeds
   - the dialog text in `enhancement-dialog.tsx`
   - tests in `inventory.test.ts`
6. Drop rates come from the rarity: `rarityDropRate` and `overflowFoodPicks` in `config.ts`.

### Changing numbers
Everything numeric is in `config.ts` (`INVENTORY_CONFIG`) or on the catalog entry: XP, multipliers, saturation, loot counts and intervals, rarity rates, restore ratios, effect sizes and charges, and `maxHold`. Past loot is a snapshot and isn't recomputed. Bump `lootVersion` when the loot **rules** change.

## 11. Guide: adding characters

A character is a DB row plus a Rive model folder. Everything about it is data.

1. **Rive files:** `public/character/rive/<model>/stage1.riv … stageN.riv`.
   - Each file needs the state machine `Stage` with the triggers `idle`, `working`, `happy`, `fail`, `encouraged`, `flexing` and `evolve`.
   - `evolve` must end on the next stage's idle pose and last `RIVE_EVOLVE_MS` (3333 ms, `rive-character.tsx`).
   - The 4 current characters share the model `one` (copied from `characters_generation/one/`).
2. **Thumbnail:** `public/character/thumbnail/<file>.png` (512×512 recommended).
3. **DB row** (`characters`). Example:

   Copying an existing row keeps every other column valid:

   ```sql
   insert into public.characters (name, description, "group", growth_step, preferred_foods, disliked_foods, rive_model, rive_stage_levels, thumbnail)
   select '新キャラ', '説明', "group", growth_step,
          array['fresh_fish','sun_grain'], array['prime_meat','mystic_egg'],
          'one', array[1,5,10,25,45], 'one.png'
   from public.characters where id = 1;
   ```

   - `preferred_foods` / `disliked_foods`: 2 + 2 food keys from `FOODS`, with no overlap. Any key not listed is neutral.
   - `rive_stage_levels`: the level at which each stage file starts. It must have as many entries as there are files, and start at 1.
   - `growth_step`: the XP curve and the reward growth-stage factor (`src/lib/character/level.ts`).
   - `thumbnail`: a file name in `public/character/thumbnail/`. If null, `/character/thumbnail/<rive_model>.png` is used.
4. Nothing else: the wizard carousel (with 好物 / 苦手 icons), cards, the Rive component and the loot preference rolls all read these columns.

## 12. Tuning cheatsheet

| Want | Change |
|---|---|
| Feeding worth more | `foodBaseXp`, `preferenceMultiplier`, recipe `bonus` |
| Spamming one food hurts more or less | `saturationStep`, `saturationFeedsPerStep`, `saturationMax`, decay values |
| More items per task | `lootFoodCount`, `lootIngredientCount` |
| Rarer recipes or discoveries | `dailyRecipeEvery`, `streakDiscoveryEvery`, `timeBonusPerChoice` |
| More rare enhancements | `rarityDropRate` |
| Restores easier or harder | `streakRestoreMinLost`, effect `ratio` |
