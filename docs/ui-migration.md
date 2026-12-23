# UI migration guide: `AI Cleaned Design` → `/mvp`

One-time guide and checklist for porting the Figma redesign into this app, slice by slice. Every agent working on a UI slice reads this first and updates Sections 4 and 6 as it goes.

- Figma file: `HFQ8HeSuVQgxRkMZOOKUqj` (`Grinote-AI`)
- Source page: `AI Cleaned Design` (`2009:8471`)
- Gap page: `Missing Design` (`2211:472`). It is empty today; it is the place to park designs that still need to be drawn (see Section 6).
- Other pages in the file (`Prototype Initial`, `Prototype Amended`, `Design`) are older work. Don't use them as a source.

---

## 1. Goal and scope

- Port the `AI Cleaned Design` visual design into the `/mvp` Next.js app one slice at a time (Section 4).
- **Out of scope for now:** the top / landing page (`/`, `src/app/page.tsx`), and any side-menu page that has no Figma frame. Those go to Section 6 and `Missing Design`; don't invent a design for them.
- **Behavior stays with `/mvp`.** Server Actions, DB logic, validations, guards, limits and routing in this repo are the source of truth. Figma decides layout, visual styling and UI states only. When the two disagree on behavior (a button Figma lacks, a state Figma doesn't show, a different flow), the code wins until the user decides otherwise in Section 6.

---

## 2. Design system and token strategy

### Figma variables (`Components / Shared`, `2166:4013`)

These are the only variables defined. Read with `get_variable_defs`.

| Variable | Value | Likely role |
|---|---|---|
| `teal` | `#00bd9d` | primary action / accent |
| `dark` | `#33152a` | app background (plum) |
| `white` | `#ffffff` | text on dark, light surfaces |
| `selected` | `#3c2033` | selected / active row |
| `amber` | `#f5ca83` | highlight / warning / reward accent |
| `panel` | `#562f4a` | cards, panels, sheets |

The "likely role" column is a guess from the names. Confirm it from `get_design_context` on the first frames of Slice 0.

### Token rules

- Most screen frames are **not bound to these variables** yet; they carry raw values. Don't copy raw hex, px or radius values into each page.
- Map every color, radius, spacing and font size to a **semantic CSS token** in `src/app/globals.css`. Today that file has the default shadcn neutral palette (`:root` light, `.dark` class) mapped through `@theme inline` (`--color-primary`, `--color-card`, `--color-popover`, `--color-sidebar-*`, `--radius-*`, …). Change the values behind these tokens (and add new semantic ones where needed, e.g. `--color-panel`, `--color-selected`, `--color-highlight`) so `src/components/ui/*` picks them up without per-page overrides.
- Keep the existing non-palette tokens: `--nav-gutter` (space kept for the floating project navigation), the `media-*` tokens of the `@videojs` player, the mini-tools flash keyframes, and the `react-day-picker` animation block.
- Whether the plum/teal palette replaces the light palette globally is an open decision (Section 6, Q1).

### Shared pieces to build once (Slice 0)

| Piece | Figma | Notes |
|---|---|---|
| Typography | — | `Noto_Sans_JP` via `next/font/google` in `src/app/layout.tsx` (`<html lang="ja">`). Keep it; match Figma sizes/weights through tokens. |
| Diagonal plum background | `Background / ThreeTrapezium` (`2246:7548`, 3928×1128) | Wide (two screens). Decide how it is cropped / scaled on smaller viewports. |
| Floating pill sidebar | `Navigation / ProjectSidebar` (`2166:4012`) | Live: `src/components/navigation/project-navigation.tsx`. Icon set differs from live (Section 6, Q3). Submenu: `Overlay / Sidebar / FileSubmenu` (`2166:3481`). |
| Main menu drawer | **`Panel / MainDrawer` inside `Page / Global / ProjectList` (`2009:9831`) is the source of truth** (Q20); the component `Navigation / MainDrawer` (`2204:5930`) is an older plain version and was not edited | Live: `src/components/navigation/app-menu.tsx` (right `Sheet`: アカウント / プロジェクト / カレンダー + ログアウト), mounted by `app-menu-mount.tsx`. |
| Assistant trigger | `Button / OpenAssistant` (`2048:2020`, 66×66) | Live: `src/components/assistant/assistant-drawer*.tsx`. |
| Brand marks | `Asset / Grinote Logo` (`2009:9760`), `Asset / GrinoteLogoMark` (`2246:7538`) in `Assets / Brand` (`2017:1270`) | Static exports are fine (live favicon is `/logo.svg`). |

### Frame size and responsiveness

All Figma screen frames are **1920×1080**. Nothing below 1920px is designed. Behavior at 1440 / 1280 / narrow widths follows the decision in Section 6, Q2. Until it is decided, don't hardcode 1920-based pixel widths.

---

## 3. `/mvp` technical guardrails

Every agent editing UI must keep these:

1. **Stack:** Next.js 16 App Router, React 19 with the React Compiler, Tailwind v4 configured in `src/app/globals.css` (no `tailwind.config`). Read `node_modules/next/dist/docs/` before touching Next APIs (see `AGENTS.md`).
2. **Component library:** shadcn `base-nova` style on `@base-ui/react`. Restyle the primitives in `src/components/ui/*`; **never swap them for Radix** or another library.
3. **Dates:** keep the custom `DatePicker` (`src/components/ui/date-picker.tsx`); never `<input type="date">`. Figma: `Popover / Shared / DatePicker` (`2228:7793`).
4. **Don't break these internals:**
   - React Flow in `src/components/flow/flow-client.tsx` (and `task-node.tsx`, the `.react-flow__node` rules in `globals.css`).
   - The Tiptap editor in `src/components/richTextEditor/`.
   - The Rive canvas in `src/components/rive/rive-character.tsx` (state machine, triggers, `level`).
   - `MiniToolsLayer` (`src/components/mini-tools/mini-tools-layer.tsx`): `<body>` portal, `z-1000` calculator / `z-1001` timer, and the `MutationObserver` that strips `inert` / `aria-hidden`.
5. **Copy and flags:**
   - The UI is Japanese only (`docs/mvp-8-7.md`). Figma text is a guide; keep the live wording unless the user approves a change.
   - Read-only text hides line-end periods through `src/lib/text/trailing-period.ts`. Keep using it.
   - Leave `NEXT_ACTION_ENABLED = false` (`src/lib/next-action/config.ts`) and `TUTORIAL_ENABLED = false` (`src/lib/tutorial/config.ts`) as they are unless the user asks.
6. **Real data, real assets:** dynamic values, Rive character animations (`public/character/rive/…`), character thumbnails and item icons (`public/items/`, generated by `npm run items:icons`) stay wired to real data. Export from Figma only static brand marks and icons. Never ship Figma sample data (e.g. the `Examples / …` frames) as content.
7. **No silent removals:** never remove, hide or relocate a working button, card, dialog or flow because Figma lacks it. Each one needs the user's explicit answer, logged in Section 6.
8. **No autocomplete, anywhere.** Every text input has `autoComplete="off"` plus the password-manager ignore flags (`data-1p-ignore`, `data-lpignore`, `data-bwignore`, `data-form-type`). It is forced inside the primitives (`NO_AUTOFILL` in `src/lib/no-autofill.ts`, spread after the props in `ui/input.tsx`, `ui/textarea.tsx`, `ui/combobox.tsx`, `ui/questionnaire.tsx`, `ui/duration-field.tsx`), so a caller's own `autoComplete` value (e.g. `username`, `new-password`) is ignored. A new raw `<input>` / `<textarea>` or input wrapper must spread `NO_AUTOFILL` too. The user asked for this in more than one slice: never re-enable it.

---

## 4. Ordered migration slices and mapping table

Status legend: `[ ] pending` · `[~] in progress` · `[x] done`. Tick a slice only after the Section 5 step 7 checks pass.

Overlay lists come from **name matching** in the metadata. Prototype wires haven't been read yet; Section 5 step 3 adds them per slice.

### Slice 0. Foundation and shared shell — `[x] done`

| | |
|---|---|
| Code | `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/*`, `src/components/navigation/*`, `src/components/assistant/assistant-drawer*.tsx` |
| Routes | all (shell) |
| Figma | `Components / Shared` (`2166:4013`): `Background / ThreeTrapezium` `2246:7548`, `Button / PrimaryAction` `2166:4019`, `Button / SecondaryAction` `2166:4021`, `Button / DangerAction` `2228:8692`, `Button / ModalAction` `2204:5813`, `Nav / ReturnPill` `2166:4014`, `Shell / ModalDialog` `2204:5875`, `Dialog / Header` `2204:5814`, `Dialog / Footer` `2204:5819`, `Shell / RightSheet` `2204:5824`, `Shell / ContextMenu` `2204:5886`, `Toast / NotificationStack` `2204:5895`, `Popover / Shared / DatePicker` `2228:7793`, `Popover / Shared / InfoTooltip` `2228:7853`, `Feedback / LoadingSkeletons` `2228:7775`, `Icon / LoadingSpinner` `2246:7549`, `Badge / CountPill` `2204:5831`, `Badge / SidebarNoticeDot` `2204:5846`, `Badge / ProjectStatus` `2204:5833`, `Banner / BlockingNotice` `2204:5847`, `Card / TaskStat` `2228:8694`, `Header / VerdictStatus` `2166:4034`<br>`Components / Navigation` (`2166:3480`): `Navigation / ProjectSidebar` `2166:4012`, `Navigation / MainDrawer` `2204:5930`, `Overlay / Sidebar / FileSubmenu` `2166:3481`<br>`Button / OpenAssistant` `2048:2020`; `Assets / Brand` `2017:1270` |
| Overlays / states | `Dialog / Shared / UnsavedChangesGuard` `2204:9905`, `Overlay / Shared / LoadingAndToasts` `2204:9937`; `Components / Select Lists` (`2256:7960`): `Row / SelectOption` `2256:7984` and the top-level `Indicator / SelectedBar` frames (`2256:7962`…`2256:8106`, loose on the page outside any section); `Reference / Feedback` `2051:2561` (top-level frame) |
| Status (2026-12-22) | **Done.** Tokens, `ui/*` restyle, `alert-dialog.tsx`, shared leave guard (`components/miscellaneous/confirm-dialog.tsx`), two-pill sidebar with the Figma SVGs (`public/shell/nav/`), Files submenu + connectors, collapse chevron, main drawer, assistant trigger (`public/shell/open-assistant.svg`), `components/layout/app-background.tsx` (`ThreeTrapezium`, not placed on any page yet: later slices add it), single-theme toaster / loading overlay / spinner, `html.dark`. Checked in the browser at 1920, 1600, 1440, 1280 and a narrow pane: sidebar, submenu, drawer, assistant, leave dialog (both buttons), date picker, tree context menu, background preview. `npx tsc --noEmit` and `npm test` (592) pass. **Not exercised directly:** a toast of each tone (styled via Sonner variables in `ui/sonner.tsx`), `Dialog / Shared / UnsavedChangesGuard` on the phase picker and logout. **Kept for later slices (saved, unused so far):** `public/brand/grinote-logo.svg`, `public/shell/loading-spinner.svg`, `public/shell/background/two-tone-split.svg` (loading screens, Slice 8). **Leftovers (light-styled, belong to their slice):** login "forgot password" link is hard-coded blue (Slice 1); materials toolbar uses yellow/blue/white buttons and the assistant button sits over the materials rail (Slice 4); assistant drawer overlay still blurs the page (Slice 8); the assistant button's circle (`#33152A`) is invisible on the current `#33152A` page background and only reads on Figma's lighter plum pages. |
| Notes | Palette and theme mode depend on Section 6 Q1; sidebar icon list on Q3. `Card / PhaseScoreCard` `2204:5856`, `Card / TimerOption` `2228:8742` and `Row / AuthErrorReason` `2228:8697` also live in Shared but belong to Slices 7, 6 and 1. |

### Slice 1. Auth and access — `[x] done`

| | |
|---|---|
| Routes | `(auth)/login`, `(auth)/signup`, `(auth)/forgot-password`, `(gate)/reset-password`, `(gate)/verify`, `(gate)/welcome`, plus the `auth/confirm` and `auth/callback` route handlers (they render no page; their states show elsewhere) |
| Figma | `Screens / Access` (`2017:1265`): Login `2009:8481`, ForgotPassword `2009:8565`, ResetPassword `2009:8636`, SignUp `2009:8711`, SignUp / ConfirmationSent `2045:1384`, InitialUsername `2045:1481` (→ `/welcome`), VerifyGate `2228:7252` (→ `/verify`), CallbackError `2228:7283`, Confirming `2246:7619` |
| Overlays / states | `Components / Inline States`: `State / AuthValidationErrors` `2246:7683`, `State / VerifyGateCooldownAndAlerts` `2246:7667`; Shared: `Row / AuthErrorReason` `2228:8697` |
| Notes | Behavior per `docs/account-system.md` (Supabase Auth only, username-or-email login, Google / X OAuth). CallbackError and Confirming have no page route; see Q13 / Q14. |
| Status (2026-12-23) | **Done** (decisions Q11–Q19). `components/auth/auth-shell.tsx` (`AuthPage`: `AppBackground` with per-screen watermark words, flame logo → `/`, `auth-menu.tsx` drawer, right-aligned column; `AuthNotice`, `AuthLink`), `auth-error-screen.tsx` (CallbackError layout, shown in place of the form on `?error=`), `Button` size `auth`, `FormTextField appearance="auth"`, `OAuthButtons variant="tile"`, `AppBackground watermarks` prop, `lib/account/auth-ui.ts` (+ test: error reasons, resend cooldown). Login / signup / forgot / reset / welcome / verify restyled; the `(auth)` and `(gate)` layouts now only pass children through. Checked in the browser through a temporary preview route at 1920, 1280 and 800: login, signup, forgot, reset (+ locked), verify (+ stored cooldown), error screen, logged-out drawer, validation text. `npx tsc --noEmit` and `npm test` (596) pass. **Not exercised:** real sign-in / sign-up / OAuth round trips and a successful resend (the pane was signed in); `/welcome` was only checked through the shared form. **Left for later:** `AuthErrorNotice` / `AuthInfoNotice` in `auth-card.tsx` are still the old bordered alerts, used only by the account page (Slice 2); `キャラクター` / `問い合わせ` drawer rows do nothing yet (pages missing). |

### Slice 2. Global pages — `[x] done`

| | |
|---|---|
| Routes | `/dashboard` (project list), `/calendar`, `/account` |
| Figma | `Screens / Global` (`2017:1266`): ProjectList `2009:9767`, ProjectList / LifecycleAndArchive `2204:6277`, Calendar `2009:13539`, Calendar / DaySelected `2204:6387`, Account `2009:13626`, Account / ExtendedStates `2204:6483` |
| Overlays / states | `Components / Inline States`: `Toggle / ProjectArchiveAccordion` `2228:8081`, `Banner / AccountCooldown` `2228:8057`, `Banner / PendingEmailVerification` `2228:8067`, `Field / GenderCustomInput` `2228:8070`, `Card / OAuthNoPasswordSetup` `2228:8077`; Shared `Badge / ProjectStatus` `2204:5833` |
| Notes | Section 6 Q4 (project list). Loading files exist: `dashboard/loading.tsx`, `calendar/loading.tsx`. Calendar rules: `docs/project-settings-and-calendar.md`. Account rules: `docs/account-system.md`. |
| Status (2026-12-23) | **Done** (decisions Q22–Q26). `components/layout/global-shell.tsx` (`GlobalShell`: `AppBackground variant="Shape"` = the single diagonal panel, 81px side padding, hamburger; `GlobalTitle`) frames the three layouts. **Drawer:** `navigation/drawer-items.ts` (the 7 Figma rows) is shared by `app-menu.tsx` and `auth/auth-menu.tsx`; ログアウト moved to the footer. **/dashboard:** `project/dashboard-project-list.tsx` (pinned title + 新規プロジェクト, scrolling fixed-size cards without a scrollbar, selection), `dashboard-project-summary.tsx`, `project-status-badge.tsx`; numbers from `lib/projects/list-stats.ts` (+ pure `list-summary.ts`, tested). **/calendar:** month grid (`calendar/month-grid.tsx`, always 5 rows, Monday first, `?month=YYYY-MM`; `buildCalendarMonth` in `lib/calendar/week.ts`), day sheet in `calendar-view.tsx` (the hamburger hides while it is open through `appMenuHiddenAtom`). **/account:** two-column panels (`account-section.tsx`: `AccountSection`, `LockedHint` tooltip for locked fields), 連携解除 (`unlinkProvider`, rule `unlinkProblem`, tested) and 確認メールを再送する (`resendEmailChange`) added; `auth-card.tsx` (`AuthErrorNotice` / `AuthInfoNotice`) deleted, notices are plain text. `src/app/zz-preview/` deleted. Checked in the browser at 1920, 1280 and 800: dashboard (selection, scroll, stats), calendar (month change, day sheet, hamburger hidden), account (all panels), drawer (7 rows, toast). `npx tsc --noEmit` and `npm test` (607) pass. **Known issue, left open:** at 1920×1080 `/account` still scrolls the page a little and the profile panel does not scroll inside itself (the grid is meant to fill the remaining window height, 52rem minimum; the `lg:grid-rows-[minmax(0,1fr)]` attempt did not fix it and was not verified in the browser). **Not exercised:** a real 連携解除 / 確認メールを再送する round trip (needs the mail flow), the cooldown tooltips (no cooldown was active), a paused / completed / archived project on `/dashboard`, a 6-row month at a narrow width. |

### Slice 3. Project core — `[ ] pending`

| | |
|---|---|
| Routes | `project/[id]/dashboard`, `/tree`, `/schedule`, `/journey` |
| Figma | `Screens / Project` (`2017:1268`): Dashboard `2009:9872`, Dashboard / ExtendedStates `2204:6669`, Dashboard / PausedOrCompleted `2246:7638`; Tree / SelectTask `2009:10672`, Tree / Edit `2009:9189`, Tree / ActiveTaskReadOnly `2009:13358`, Tree / ExtendedStates `2204:6821`, Tree / AIPreview `2204:7108`; Schedule `2009:9447`; Journey `2009:9009`, Journey / TaskDetails `2009:13029`, Journey / ExtendedStates `2204:7383`, Journey / Empty `2228:7544`<br>`Components / Journey` (`2009:13016`): Journey record / Compact `2013:7373`, / Selected `2013:7382`, Journey metric `2013:7387`, `Card / JourneySpecialRecord` `2228:7856`, `Slot / JourneyEmpty` `2228:8743`, `State / JourneyEmptyDetails` `2228:8745` |
| Overlays / states | `Menu / Flow / CanvasAndNodeContextMenus` `2204:9917`, `Dialog / Schedule / CarryOver` `2204:9806`; Dialogs & Sheets: `Dialog / Tree / RequestedUpdateConfirm` `2228:8384`, `Dialog / Tree / NodeMaterialsPicker` `2228:8393`, `Dialog / Tree / DeleteNodeConfirm` `2246:7742`, `Sheet / Schedule / DayDetail` `2228:8447`; Inline States: `Badge / TreeNodeMeta` `2228:8145`, `Badge / ScheduleWarnings` `2228:8154`; Character & Inventory: `Row / CarryOverTask` `2204:6266` |
| Notes | Section 6 Q5 (dashboard blocks). `Examples / Journey / Editable Records` (`2009:13020`) is sample content for reference only. Tree internals: `docs/materials-and-tree.md`; schedule: `docs/schedule.md`; journey: `docs/journey-system.md`. |

### Slice 4. Materials — `[ ] pending`

| | |
|---|---|
| Routes | `project/[id]/materials` |
| Figma | `Screens / Materials` (`2016:1265`): List `2009:11006`, List / Empty `2050:2833`, List / FirstBatchSaved `2052:2768`, Readonly `2009:11477`, Memo `2009:11618`, Media `2009:11779`, External `2009:11949`, AddNewMaterial `2025:1265`, ExtendedViews `2204:8796`, `Components / Materials` `2009:12958`; examples `2009:12135`, `2009:12268`, `2009:12429`, `2009:12769`, `2050:3418` (reference only)<br>`Flows / Material Queue` (`2046:1491`): ReviewRequired `2046:1492`, ReviewWithoutRejected `2046:1778`, ReadyToSave `2046:2053`, ReadyWithRejected `2053:2752`, Saving `2046:2328`, SavingWithRejected `2053:2962`, PartialFailure `2046:2591`, PartialFailureWithRejected `2053:3172`, RetryReady `2046:2855`, FirstBatch `2046:3119`, SingleSave `2052:2569`; `Components / Material Queue` `2046:1384` (top-level frame)<br>`Flows / Materials Row Actions` (`2050:3754`): Menu Default `2050:3939`, Favourite `2050:3942`, Pinned `2053:2733`, FavouriteAndPinned `2050:3945`, `Dialog / EditMaterial` `2050:3948`, `Dialog / LinkMaterialToTasks` `2050:3963` (+ Selected `2050:3977`), `Dialog / DeleteMaterial` `2050:3991`, Feedback Linked / Saved / Deleted `2050:4001` / `2050:4007` / `2050:4013`, handoff `2050:4100` |
| Overlays / states | `Components / Materials Overlays` (`2246:7554`): `Row / MenuOption` `2246:7781`, `Popover / RichText / ColorAndHighlight` `2246:7782`, `Popover / RichText / LinkAndFormatMenus` `2246:7791`, `Menu / MediaPlayer / SettingsAndSubmenus` `2246:7827`, `Dialog / MediaPlayer / PlaybackError` `2246:7870`; `Popover / Materials / SortAndFilter` `2204:9840`; `Menu / MaterialRow / BusyState` `2246:7756`; Select Lists: `Select / Materials / Type` `2256:8039`, `Overlay / Materials / Type` `2256:8303`, `Select / Materials / LabelCombobox` `2256:8111`, `Overlay / Materials / LabelCombobox` `2256:8326`; Inline States `Banner / MaterialAndResetStatus` `2228:8231` |
| Notes | Tiptap editor and `@videojs` player internals stay; restyle only (`src/components/videojs`, `label-combobox.tsx`). Rules: `docs/materials-and-tree.md`. |

### Slice 5. Character, inventory and settings — `[ ] pending`

| | |
|---|---|
| Routes | `project/[id]/character`, `project/[id]/settings` |
| Figma | `Screens / Project`: Character `2009:10005`, Character / FullInventory `2204:7641`, Settings / Basic `2009:10175`, Settings / Goal `2009:10336`, Settings / Action `2009:10514`<br>`Components / Character & Inventory` (`2204:6134`): `Widget / SaturationStrip` `2204:6135`, `Widget / ActiveEffectsBar` `2204:6189`, `Card / LootItemTile` `2204:6196`, `Card / InventoryItemRow` `2204:6248`, `Row / MailboxItemStepper` `2204:6255`, `Row / InventoryHistoryItem` `2204:6261`, `Tabs / InventoryCategoryBar` `2228:7892`, `Sheet / Character / RosterManager` `2228:7989` |
| Overlays / states | `Overlays / Inventory & Rewards` (`2204:9646`): Mailbox `2204:9648`, FeedConfirmAndResult `2204:9670`, EnhancementUse `2204:9685`, RecipeAndDiscoveryBook `2204:9699`, `Sheet / Inventory / History` `2204:9718`; component dialogs `2228:7907` FeedCustomQuantity, `2228:7920` FeedResult, `2228:7930` DiscoveriesBook, `2228:7948` EnhancementSpecial, `2228:7971` MailboxPickReward<br>Settings: `Dialog / Settings / EditDreamAndStatus` `2204:9792`, `Dialog / Settings / ResetAndDeleteConfirm` `2204:9881`, `Dialog / Settings / PhaseReset` `2228:8289`, `Dialog / Settings / FullReset` `2228:8301`, `Dialog / Settings / StatusChangeConfirm` `2228:8307`, `Dialog / Settings / DeleteProjectConfirm` `2246:7947` |
| Notes | Rive canvas and `public/items/` icons stay real. Locked / editable settings fields: `docs/project-settings-and-calendar.md`; inventory: `docs/inventory-system.md`. |

### Slice 6. On air, mini-tools and task report — `[ ] pending`

| | |
|---|---|
| Routes | `project/[id]/onair`, `/task_report`, `/task_complete` |
| Figma | `Screens / On Air and Task Report` (`2017:1269`): OnAir `2251:9938`, OnAir / SelectTimer `2009:10807`, OnAir / LinkedMaterialsOpen `2204:8305`, OnAir / PausedAndBreak `2204:8459`, OnAir / MiniToolsActive `2251:9352`; Task Report / Report `2009:13260`, / Evidence `2009:13209`, / Evaluation `2009:13154`, / Analyzing `2204:8619`, / ClarifyAndCounter `2204:8643`, / FailedClaimWithoutAI `2204:8682`; Task / Complete `2009:8807`, / Complete / FullRewards `2204:8713`<br>`Components / Mini-Tools` (`2204:5931`): ShortcutSlotsBar `2204:5932`, FloatingCalculator `2204:5959`, FloatingMiniTimer `2204:6020`, FloatingBubbles `2204:6123`, `Popover / MiniTools / CounterQuickControl` `2228:7885` |
| Overlays / states | `Dialog / Timer / AbandonAndFinishConfirm` `2204:9869`, `Dialog / TaskReport / EmptySkip` `2204:9855`, `Dialog / Task / RewardBreakdown` `2204:9737`; Timer dialogs `2228:8245` PauseReason, `2246:7892` SessionComplete, `2246:7898` BreakComplete, `2246:7907` ChangeTimer, `2246:7928` StarterComplete; `Dialog / TaskReport / EvidenceDeleteConfirm` `2228:8407`; Select Lists `Select / OnAir / TimerPicker` `2256:7985`, `Overlay / OnAir / TimerPicker` `2256:8256`; Shared `Card / TimerOption` `2228:8742`; Inline States `Strip / OnAirSessionSummary` `2228:8163`, `Gallery / EvidenceUploadGrid` `2228:8199`, `Card / TaskCompleteRemainingSchedule` `2228:8218`, `Card / OnAirSpontaneousMaterials` `2246:7711`, `Banner / TaskReportDraftAndLocks` `2246:7714`; Character & Inventory `Card / RewardBreakdown` `2204:6202`, `Card / LootItemTile` `2204:6196` |
| Notes | Mini-tools guardrail (Section 3.4). Timer state machine: `docs/work-timer.md`; report: `docs/journey-system.md`; mini-tools: `docs/mini-tools.md`; rewards: `docs/reward-engine.md` (never recompute past rewards in UI). |

### Slice 7. Roadmap, counselling and spontaneous tasks — `[ ] pending`

| | |
|---|---|
| Routes | `project/[id]/roadmap`, `/roadmap/review`, `project/[id]/roadmap-counselling`, `project/[id]/spontaneous` |
| Figma | `Flows / Roadmap` (`2167:4820`): Default `2168:3054`, Empty `2256:7718`, OnePhase `2168:3615`, TwoPhases `2168:3782`, Phase2Focused `2168:3241`, Phase3Focused `2168:3428`, NewPhaseAdded `2168:4136`, FourPhases `2168:4333` / `2168:4530` / `2168:4727`, TwoPhases / Phase2Focused `2168:3959`; Review / Input `2167:4821`, / Judging `2256:7654`, / ResultFail `2167:4908`, / ResultSuccess `2167:5021`; Counselling / InitialDiscuss `2168:4954`, / InitialConfirm `2168:5049`, / AddNew `2168:5159` (+ AIProposal `2168:5268`, Edited `2168:5377`, Checked `2168:5486`, EditedAndChecked `2168:5595`), Phase1–3 Edit / Edited / Checked / EditedAndChecked (`2168:5704`…`2168:7079`)<br>`Components / Roadmap` (`2167:4010`): `Roadmap / Connector / 2px` `2167:4011`, `Reference / RoadmapStatusIconLegend` `2167:4013`, Phase fields scroll 1–3 × 4 states (`2167:4040`…`2167:4678`)<br>`Flows / Spontaneous Task` (`2166:4035`): Form `2166:4036`, Checking `2204:9386`, Clarify `2204:9410`, CheckFail `2166:4114`, CheckSuccess `2166:4188`, Rejected `2228:7509`, SelectTimer `2228:7312` |
| Overlays / states | `Dialog / Roadmap / SkipAndDeleteConfirm` `2204:9893`, `Dialog / Roadmap / DeletePhaseConfirm` `2228:8349`, `Dialog / Roadmap / ManualSetup` `2228:8355` (+ `Overlay / Roadmap / ManualSetup` `2256:8351`), `Dialog / Roadmap / PhaseExpansion` `2228:8370`; Select Lists `Select / Roadmap / ReviewNextStep` `2256:8011`, `Overlay / Roadmap / ReviewNextStep` `2256:8279`; Inline States `Banner / RoadmapPhaseReadOnly` `2228:8121`, `Row / RoadmapPhaseControls` `2228:8136`, `Banner / RoadmapDailyCaps` `2246:7699`; Shared `Card / PhaseScoreCard` `2204:5856` |
| Notes | Scoring, judge tokens, daily caps and the counselling page's own `ChatProvider`: `docs/phases.md`. Spontaneous flow: `docs/spontaneous-tasks.md`. |

### Slice 8. Project assistant and system states — `[ ] pending`

| | |
|---|---|
| Routes | assistant drawer (mounted in `project/[id]/layout.tsx`), `src/app/error.tsx`, `global-error.tsx`, `not-found.tsx`, `loading.tsx`, `project/[id]/(ready)/loading.tsx` |
| Figma | `Flows / Project Assistant` (`2048:2011`): Default `2048:2024`, Expanded `2048:2053`, ModelPicker `2048:2082`, ModelSelected ×3 `2048:2115` / `2048:2144` / `2048:2173`, Questionnaire `2048:2202` (+ Selected `2048:2231`), ScheduleConfirmation `2048:2261`, ScheduleSelection `2048:2297`, GoalTreeReview `2048:2333`, GoalTreeRevision `2053:2657`, GoalTreeAllowed `2053:2696`, MaterialsProposal `2048:2367`, SettingsProposal `2049:2250`, MemoDraft `2049:2298`, MaterialUpload `2049:2349` (+ Selected `2049:2392`), StructuredResult `2049:2440`, Applied `2048:2399`, Dismissed `2048:2423`, Answered `2048:2447`, Generating `2048:2471`, ReplyInterrupted `2048:2493`; `Page / Project / Assistant / ToolExamples` `2049:2495`; references `2048:2021`, `2048:2520`, `2049:2481`<br>`Screens / System` (`2246:7553`): Error `2246:7555`, NotFound `2246:7581`, Loading / LightLeft `2246:7601`, Loading / DarkRight `2246:7610` |
| Overlays / states | `Dialog / Assistant / ClearChatConfirm` `2228:8418`, `Dialog / Assistant / SavedChatsManager` `2228:8424`, `Menu / Assistant / OverflowActions` `2228:8505`, `Card / Assistant / ExtendedToolResults` `2228:8512`; Inline States `Card / AssistantReadAndFallbackParts` `2246:7727` |
| Notes | The ModelPicker frames name specific models; the live list comes from the server's model chain (`docs/ai-assistant.md`). Keep it data-driven. Two loading variants (light-left / dark-right): ask which goes where. |

### Slice 9. New project wizard — `[ ] pending`

| | |
|---|---|
| Routes | `project/new/goal` → `/character` → `/details` → `/complete` (order from `project/new/clientActions.ts`) |
| Figma | `Screens / New Project` (`2017:1267`), same order on the canvas: DefineGoal `2009:8472`, ChooseCharacter `2009:8872`, Details `2009:9135`, Complete `2009:8919` |
| Overlays / states | `Popover / Shared / DatePicker` `2228:7793`; Shared `Popover / Shared / InfoTooltip` `2228:7853` |
| Notes | Wizard state is `new_project_atom`; defaults per `docs/mvp-8-7.md`. The step order already matches Figma. |

---

## 5. Mandatory per-slice workflow (agent protocol)

Run these steps for every slice, in order.

1. **Read the docs.** This file, `AGENTS.md`, and the feature docs named in the slice's Notes.
2. **Fetch Figma one frame at a time.** For each frame ID in the slice, call `get_design_context` and `get_screenshot` on that single node. Never call them on a whole section or page (the page metadata alone is over 1 MB). Use `get_metadata` on one frame when you need its child IDs.
3. **Follow prototype wires and unwired overlays.** Run `get_interaction_context` (overview mode) on each primary frame and follow `NAVIGATE_TO`, `OPEN_OVERLAY`, `SET_VARIABLE` and `CONDITIONAL` targets. Then check the unwired frames listed under "Overlays / states" for the slice. Add any wired target you find to the slice's table.
4. **Inspect the live app and code.** Read the route's `page.tsx`, `serverActions.ts`, `clientActions.ts` and components. Open `http://localhost:3000/<route>` in the browser pane (dev server: `npm run dev`). If the page asks you to sign in, ask the user to sign in there; never type credentials yourself.
5. **Ask before coding.** List every block, button, dialog or state that is missing from Figma, moved, ambiguous, or needs a responsive rule. For each, offer: **Keep & restyle** / **Move to X** / **Remove or hide** / **Add to `Missing Design`**. Wait for answers and log each one in Section 6.
6. **Implement.** Use the semantic tokens in `globals.css` and the existing `src/components/ui/*` primitives. Change markup and classes, not behavior. Follow Section 3.
7. **Verify and tick.** Compare in the browser against each Figma screenshot, including dialogs, menus, select lists, empty and error states. Run `npx tsc --noEmit` and `npm test`; both must pass. Then set the slice to `[x]` in Section 4 and note anything left open.

---

## 6. Open decisions / Q&A log

Add one row per decision. Never remove or hide a live element without a row here.

| # | Slice | Question | Decision | Date |
|---|---|---|---|---|
| Q1 | 0 | **Theme mode.** Replace the default light palette (`:root`) with plum/teal globally, with no light/dark toggle? What happens to the `.dark` block? | Global plum/teal, single theme. `:root` gets the plum values, `.dark` is made identical, the assistant's own light/dark toggle (`d` key) is removed. Unmigrated pages may show stray white/gray until their slice. | 2026-12-22 |
| Q2 | 0 | **Responsive target.** Figma is only 1920×1080. Breakpoint rules for 1440px and 1280px laptops, and for narrow viewports (sidebar, drawer, assistant, background crop)? | Fluid scale from 1920 down to 1280 (`clamp`). Below 1024px: compact sidebar pill, full-width drawer, background crops from the left. | 2026-12-22 |
| Q3 | 0 | **Sidebar mismatch.** Figma has 2 stacked pills (8 icons, no Journey icon, a bottom collapse chevron `^`); live has 1 pill with 9 icons including Journey. Exact icon list and order, and where does Journey live? | Figma order, two pills: Logo (→ dashboard), Dashboard, Schedule, Roadmap, Files (submenu: ジャーニー, マテリアル), Character, Settings / Tree, OnAir, `^`. The chevron collapses the primary pill (state in localStorage). Tooltips, link-pending spinner and red notice dots are kept. | 2026-12-22 |
| Q4 | 2 | **`ProjectList` (`/dashboard`).** Scrolling with 14+ active projects, placement of `+ 新規プロジェクト`, the `カレンダー` link, the `進行中` badge, and the archive accordion. | TBD | |
| Q5 | 3 | **`Project / Dashboard`.** What happens to live blocks not on Figma's main frame: `フェーズの進捗` card, `予定` card + `単発タスクを始める`, `連続記録` sub-cards, `ジャーニーを見る` button? | TBD | |
| Q6 | all | **Missing designs.** Which gaps get drawn on `Missing Design` (`2211:472`) before their slice starts? (Candidates so far: the landing page `/`, side-menu pages without frames: お知らせ, アシスタント, キャラクター, 問い合わせ, サイトトップ from the main drawer, Q7.) | TBD | |
| Q7 | 0 | **Main drawer items.** Figma's canonical drawer lists アカウント, プロジェクト, お知らせ, アシスタント, キャラクター, 問い合わせ, サイトトップ; live has an avatar header, アカウント / プロジェクト / カレンダー and ログアウト. | Keep the live items in the Figma drawer style. お知らせ, アシスタント, キャラクター, 問い合わせ, サイトトップ are not built; they go to `Missing Design` (Q6). | 2026-12-22 |
| Q8 | 0 | **Unsaved-changes guard.** Live uses `window.confirm`; Figma has `Dialog / Shared / UnsavedChangesGuard`. | Use the Figma dialog for the shell links, logout and the phase picker. Same rule as today. Browser back/reload keeps the native prompt. Other `window.confirm` sites stay until their slice. | 2026-12-22 |
| Q9 | 0 | **Phase picker** (`PhaseSelector`, top-center of project pages) is not in any shell frame. | Keep in place, restyle with the select tokens. | 2026-12-22 |
| Q10 | 0 | **Page-specific Shared pieces** (`Nav / ReturnPill`, `Header / VerdictStatus`, `Card / TaskStat`, `Badge / ProjectStatus`, `Banner / BlockingNotice`, `Badge / CountPill`). | Slice 0 delivers tokens, `ui/*` primitives and the shell only. Each piece is built in the slice that first uses it. | 2026-12-22 |
| Q11 | 1 | **Drawer on auth / gate pages.** | Same main drawer as the app, signed-out variant (`auth-menu.tsx`): アカウント → `/account` (the proxy / layout sends it to login), プロジェクト / お知らせ / アシスタント disabled at 65% opacity, キャラクター and 問い合わせ enabled but do nothing yet (pages missing), サイトトップ → `/`. Logo (top left) → `/` too. | 2026-12-23 |
| Q12 | 1 | **Signup success.** | Keep the live redirect to `/verify`. The fallback "確認メールを送信しました…" notice is teal text above the button (Figma ConfirmationSent style and position). | 2026-12-23 |
| Q13 | 1 | **CallbackError.** | No new route. `/login?error=…`, `/signup?error=…` and `/verify?error=…` show the CallbackError layout (`auth-error-screen.tsx`) in place of the form, with one reason row (duplicate email / expired link / the live message). `確認メールを再送する` (→ `/verify`) only appears on `/verify` (needs the session). | 2026-12-23 |
| Q14 | 1 | **Confirming.** | Not built (the route handlers redirect instantly). Visual stays in Figma for a later loading state (Slice 8). | 2026-12-23 |
| Q15 | 1 | **Verify resend cooldown.** | UI-only 60 s countdown after a successful resend (`あと◯秒で再送可能`), end time in localStorage `grinote:verify-resend-until`. Supabase's rate limit and error text unchanged. | 2026-12-23 |
| Q16 | 1 | **Social sign-in.** | 36px icon tiles (Google, then X) after a caption; each tile starts that provider's login / signup / link (`startOAuth`), with `aria-label` and `title`. The account page keeps the text buttons. | 2026-12-23 |
| Q17 | 1 | **Copy.** | Figma layout and headings (お帰りなさい！, ようこそ！), live labels, placeholders, button labels, notices and the "MVP" wording. | 2026-12-23 |
| Q18 | 1 | **States Figma lacks.** | Keep all of them. No bordered boxes anywhere on the auth screens: errors are small `#FF5656` text under the field (right-aligned), notices are plain teal / red text. Eye button stays as live. Hover / focus tooltip hints stay. The signup line about Google / X registering is removed. | 2026-12-23 |
| Q19 | 1 | **Layout and background.** | `AppBackground` = the Slice 0 plum diagonal background component (`components/layout/app-background.tsx`); it now takes per-screen watermark words as in Figma (login: CONSTANT / PROGRESS, signup: FIRST STEP / ACCOMPLISH, others: GRINOTE). Form column right-aligned, fluid 1920 → 1280, centred below 1024. All auth buttons use the shared 50px / 12px `auth` size (also on verify and the error screen). | 2026-12-23 |
| Q20 | 0 / 1 | **Side menu style.** The coded drawer followed `Navigation / MainDrawer` (`2204:5930`, plain list with a title); `Page / Global / ProjectList` has a different one. | Use the ProjectList one (`Panel / MainDrawer`, `2009:9831`): flat `panel` sheet, ✕ top left, flame logo top right, 32px links right-aligned with a line icon on the right (user, folder-open, bell, bot, cat, info, house; lucide equivalents). Shared by the app menu (`app-menu.tsx`: アカウント / プロジェクト / カレンダー, profile and ログアウト at the bottom) and the signed-out menu (`auth-menu.tsx`) through `navigation/main-drawer.tsx`. Figma component `2204:5930` left as is (not needed for other slices; treat `2009:9831` as the reference). | 2026-12-23 |
| Q21 | 1 | **Auth inputs.** Browser / password-manager suggestion box and tooltip position. | Auth screens set `autoComplete="off"` (plus the common password-manager ignore flags) on every field; the hover / focus hint tooltip opens below the input, right-aligned. | 2026-12-23 |
| Q22 | 2 | **Main drawer on every page with the hamburger.** | Always the 7 rows of `Page / Global / ProjectList` (アカウント, プロジェクト, お知らせ, アシスタント, キャラクター, 問い合わせ, サイトトップ). Signed in: all enabled; お知らせ / アシスタント / キャラクター / 問い合わせ have no page yet (`Missing Design`) and answer with a toast `準備中です` (top centre). `カレンダー` leaves the drawer (reached from the 📅 link next to the dashboard title). アシスタント stays a toast everywhere (opening the project assistant is Slice 8). ログアウト sits at the bottom of the drawer under the profile. Signed out: same rows, with プロジェクト / お知らせ / アシスタント dimmed as in Q11. Supersedes Q7's live item list. | 2026-12-23 |
| Q23 | 2 | **/dashboard (Q4).** | Figma two-pane layout. Card click selects (teal border, summary on the right, Rive of the active character in the middle); スタート opens the project. Summary numbers: 31% = completed tasks of the active phase ÷ its tasks (all tasks when no phase is active), 23日 = `projects.streak`, 50タスク = distinct tasks the user worked on (abandoned attempts excluded, each 単発タスク counts once), 今日 = 未完成 (an open entry for today or earlier) / 完了 / 予定なし (– for a paused or finished project). Title and `+ 新規プロジェクト` are pinned; fixed-size cards scroll vertically with no scrollbar. `カレンダー` stays as an icon link beside the title (→ `/calendar`); heading is `プロジェクト`. Every card has the 4-state status badge. No archive accordion: completed / archived projects are normal cards after the running ones; their button reads `開く` and is disabled (the card can still be selected). The small project colour dot stays on the card (may be removed later). | 2026-12-23 |
| Q24 | 2 | **/calendar.** | Month grid only (the week carousel is gone), always 5 rows × 7 columns, Monday first: a month that would need a 6th row loses its last day(s) from its own grid; they show in the first row of the next month's grid. ‹ › chevron buttons, `今月` button, ←/→ keys, month in `?month=YYYY-MM`. Weekday header added. Project / phase selects sit beside the title, the legend is in an ⓘ popover; with no projects the page is the same empty month (no back arrow, no empty-state box, no selects). Day cell opens a 420px right sheet (the grid shrinks from 1280px up, full screen below 1024px); the hamburger is hidden while the sheet is open and the sheet's ✕ closes it (Esc too). The sheet keeps every live detail of the old day panel. The `プロジェクト色凡例` caption is dropped. Project colours keep their keys. | 2026-12-23 |
| Q25 | 2 | **/account.** | Figma `Account / ExtendedStates` is the source (the base frame has copy-paste errors: clipped email button, 確認メールを送る on the username panel, ユーザー名 / 国籍 on the profile). Two columns from 1024px, the profile panel scrolls inside itself. A locked field (cooldown, unconfirmed email) is disabled and a tooltip on hover / focus says why and when it opens again. Notices are plain coloured text (no boxes); `auth-card.tsx` removed. Pending email change shows the text plus `確認メールを再送する` (new `resendEmailChange`, `auth.resend`). `連携解除` is built (`unlinkProvider`: refused for the last login method or when the account would become unverified; the notification address falls back to the main one). Password panel shows `1/1` / `0/1`; Google / X-only accounts get the `OAuthNoPasswordSetup` card. Unconfirmed emails are not listed. The page logout button is gone (drawer). Username change uses the shared confirm dialog. Avatar `削除` is disabled without a photo. Profile `保存` is at the panel's top right; the username rule hint is a tooltip; the source note (メイン・Google) stays in the notification select only; panel title `メール通知`, checkbox text `メールで通知を受け取る`. | 2026-12-23 |
| Q26 | 2 | **Figma drawers.** | Every page that has the hamburger shows the `Page / Global / ProjectList` drawer. On the `AI Cleaned Design` page 25 outdated `Panel / MainDrawer` groups (all Materials screens and queue flows, the 4 `Example / Materials` frames, `Page / Project / Dashboard`) still had the old English link list; their `Navigation / DrawerLinks` is now a copy of the reference one (all 44 panels have the same structure). Each frame keeps its own open / close variable and its アカウント / プロジェクト navigation; their old キャラクター → ChooseCharacter jump was dropped (the row is a `準備中` toast in the app). The 30 Roadmap screens use an older drawer layout with the same 7 Japanese rows and were left as they are. The drawers are hidden in the file by prototype variables, so the result was checked by structure (not by screenshot). | 2026-12-23 |
| Q27 | 2 | **Autocomplete and small fixes after review.** | Autocomplete is off for every input (Section 3 rule 8). The /dashboard summary blocks have fixed heights (name 2 lines, description 3 lines, character name 1 line) so nothing below moves when another project is selected, and the list scrolls by itself (no `scrollIntoView`, which also moved the page). /account is meant to fill the window with no page scroll (the grid takes the remaining height, 52rem minimum) and the profile panel to scroll inside itself with no scrollbar (scrollbar hidden): **still broken at 1920×1080, left as a known issue** (see the Slice 2 status). | 2026-12-23 |
| Q28 | 2 | **Calendar menu item (Missing Design).** | The main drawer has no `カレンダー` row in Figma. The app dropped it (the calendar opens from the 📅 link beside the dashboard title). A proposal frame `Missing / Navigation / MainDrawer / CalendarItem` (the ProjectList drawer with a `カレンダー` row after プロジェクト) and a note are on `Missing Design` (`2211:472`, node `2290:7873`); position, icon and wording still need a design decision. | 2026-12-23 |

---

## 7. Reusable slice prompt

Copy, fill in the slice, and send:

> Follow `docs/ui-migration.md`. Next slice: **[Slice # / Name]**. Fetch each relevant Figma frame node ID individually, run `get_interaction_context`, check related unwired dialogs/sheets/inline states, compare to the live page and code, and **ask me questions before coding** about any missing, moved, or unclear parts.
