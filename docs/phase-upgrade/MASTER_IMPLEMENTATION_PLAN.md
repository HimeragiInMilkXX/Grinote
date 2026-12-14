# Grinote — Adaptive Phase-Based Progression: Implementation Plan

Status: **Decisions D1–D14 answered. Awaiting plan approval. No code or DB changes made.**
Legend: **[V]** verified in code or the live DB (read-only queries); **[A]** assumption / inference; **[R]** recommendation awaiting approval.

## Context

A Grinote project is one finite journey: one `final_goal`, one tree with a single root, one journey. When the tree is done there is nothing meaningful left to do, and the character stops growing unless the user invents busywork. Long ambitions also can't be decomposed up front.

The upgrade adds a phase layer between the project and its tree and journey:
- an Ambition (project level)
- an ordered roadmap of phases, each with its own tree, tasks, journey, reflection and summary
- AI-assisted discovery, review and expansion, with explicit user approval at every step
- up to 3 characters per project, with lifetime and overflow XP
- a project lifecycle: active / paused / completed / archived

Materials, characters and cumulative progress stay project-level.

---

## A. Existing system audit

### A1. Architecture [V]
- Next 16 App Router, React 19 with the compiler, Supabase (RLS plus guard triggers plus plpgsql RPCs), Jotai, shadcn/base-ui, Vercel AI SDK v7.
- Per-route `serverActions.ts`. Pure domain logic lives in `src/lib/**`, with Vitest tests next to it.
- Live DB: a single Supabase project, **"Grinote"** (`kjlpoyddisxfdpdmweob`, ap-northeast-2). It has 5 auth users, 9 projects (2 owners), 94 nodes, 77 records, 41 journals and 0 materials.

### A2. Project and goal model [V]
- `projects` columns: `name`, `description`, `final_goal`, `achieve_date_goal`, `daily_time_goal`, `work_days`, `color`, `character_id`, `character_given_name`, `character_name_changed_at`, `character_xp` (numeric), `character_level`, `streak`, `tutorial_progress`, `last_opened_at`, `created_at`.
- `final_goal` is locked by `projects_guard_settings` (`project_locked_field`). It is copied once into the root node's `task_name` (`src/app/project/new/serverActions.ts` `addRootNode`).
- The project insert and the root insert are **not** in one transaction.
- `final_goal` is used in:
  - `get_project_info`, `system-prompt.ts`
  - the journey analysis prompt (`task_report/serverActions.ts` → `src/lib/journey/prompt.ts`)
  - the 単発 relevance check (`spontaneous/serverActions.ts`)
  - next-action (disabled), the settings panel (read-only), and the complete panel
- The UI text 「最終目標」 appears in `active-task-tooltip.tsx`, `project-danger-zone.tsx`, `suggestions.tsx`, and in errors in `materials/serverActions.ts`, `materials/proposal.ts` and `schedule/rules.ts`/`errors.ts`.
- **No lifecycle exists**: there is no status column, and no "project complete" or "tree complete" logic anywhere.

### A3. Tree [V]
- `nodes` columns: `id`, `project_id`, `parent_node_id`, `isRoot`, `isAction`, `isLoop`, `repetitions_required`, `repetitions_completed`, `isCompleted`, `time_limit`, `pos_x`, `pos_y`, `suggested_timer`, colors, `task_name`, `description`.
- There is exactly one root per project. `saveGraphToNodes` / `fetchGraph` (`tree/serverActions.ts`) are scoped by `project_id`. `tree-changes.ts` enforces the root, completed and protected-loop rules.
- The `trg_auto_complete_parent` trigger completes **non-action** parents when all their children are complete. It never completes the root.
- **A non-action leaf never completes.** No "optional task" concept exists.
- Loops complete when `repetitions_completed >= repetitions_required`, which is finite, inside `complete_task_with_reward`.

### A4. Records, journal and journey [V]
- Statuses are active/paused/reviewing/completed/abandoned. The `records_one_open_per_project` unique index allows one open record per project.
- `task_journals` is 1:1 with a record and frozen by `task_journals_guard` once confirmed; only evidence removal is allowed after that.
- `loadJourneyEntries` and `computeJourneyStats` (`src/lib/journey/history.ts`) are per project.
- Streaks come from `src/lib/rewards/streaks.ts`, via `loadStreakStatus` and `loadDailyTaskStreak` in `src/lib/inventory/server.ts`.
- RLS on `records` is `auth.uid() = user_id` for ALL, so **the owner can update any of their records directly**. This is a known limit in the repo.

### A5. Calendar, schedule and reports [V]
- `/calendar` is cross-project. `getCalendarData` reads projects, records and schedule_items by user. The pure logic is `src/lib/calendar/week.ts` and `day-panel.ts`.
- `/project/[id]/schedule` is the per-project planner. `schedule_items` is keyed by node. Its window runs from `created_at` to `achieve_date_goal`.
- **There is no separate Reports or Analysis page.** "Reports" are task reports, shown in the journey. "Analysis" is the per-task AI analysis plus `computeJourneyStats`.

### A6. AI assistant [V]
- `api/chat/route.ts` receives `{messages, model, project_id, context}`. The system prompt contains **no project data**; the model reads everything through tools.
- Chat history is an in-memory Jotai atom. It is not persisted and not keyed per project.
- Human-in-the-loop patterns:
  - `ask_user` (questionnaire, no `execute`)
  - `propose_goal_tree`: the canvas preview applies the changes, and nothing is saved until the tree is saved
  - `propose_schedule` / `propose_project_settings` / `propose_materials`: the card applies ticked items through a server action that re-validates them
- **Nothing can send a prompt into the assistant from outside the chat.** `assistantDrawerOpenAtom` exists. The `/project/new/**` wizard has **no assistant**.
- The identifier `phase` is already used: `GoalRelevance.phase` in 単発. New identifiers must avoid collisions.

### A7. Materials [V]
Project-owned. `material_nodes` links materials to nodes (cascade). The root can't hold materials.

### A8. Characters, XP and feeding [V]
- There is one character slot per project, stored as `projects.character_*`. `character_id` is locked.
- `characters` is a catalog of 4 rows, all with `rive_stage_levels {1,5,10,25,45}` and `growth_step {1:50,5:100,10:150,25:200,45:400,50:500}` × `LEVEL_XP_REQUIREMENT_SCALE=5`.
- **There is no level cap anywhere.** `getLevelState` levels up forever.
  - The Rive appearance reaches its final stage (stage5) at **Lv45** (34,750 XP).
  - The reward formula's growth stage maxes at **Lv50** (44,750 XP).
  - The current maximum in the DB is Lv10 / 3,525 XP.
- XP writes happen in two places:
  - `complete_task_with_reward`, which checks `xp_conflict` against `p_expected_xp` and is idempotent on a completed record
  - `commit_inventory` (feeding)
- RLS on `projects` lets the owner write `character_xp` directly, because the guard trigger doesn't cover it.
- Feeding preferences come from the character catalog row. The inventory (`project_inventory`) is project-wide.
- The reward `characterFactor` is `1 + 0.5 × stage/maxStage` for the project's single character.
- **There is no character deletion flow.** `reward_breakdown` has no character id.

### A9. Authorization [V]
- `projects` and `records` RLS: the owner can do everything. `nodes`: the owner of the project.
- `task_journals`: owner select/update/insert, with guards.
- `characters`: readable by everyone.
- The RPCs are security invoker, except the account RPCs.

### A10. Tests [V]
- Vitest unit tests for about 40 pure modules in `src/lib/**` and `src/tools`.
- Manual SQL check scripts live in `supabase/tests/`; each rolls back by raising at the end.
- Model evals (Ollama).
- **No e2e or Playwright.**

---

## B. Impact analysis

| Area | Impact |
|---|---|
| Phase-scoped queries | Every query on nodes, records or journals filtered by `project_id` gets a phase scope. That is about 30 call sites: tree, onair, task_report, task_complete, journey, schedule, spontaneous, rewards and streaks, navigation, mini-tools, calendar, and tools. Streaks, XP and focus time stay **project-wide** (no change). |
| Tree | `fetchGraph` / `saveGraphToNodes` and `propose_goal_tree` target the **active phase**. The canvas gets a read-only mode for a historical phase. |
| Root node | Becomes a per-phase root. Its label is the phase title and its description is the objective. UI text 最終目標 becomes the phase-goal term. |
| Reward RPCs | `complete_task_with_reward` and `commit_inventory` write XP to the **active character row** instead of `projects`, and refuse a closed phase. |
| Characters | All 15 readers and writers of `projects.character_*` move to a new roster table. This touches the wizard, dashboard, onair, task_complete, the character page, settings, the test panel and inventory `loadInventory`. |
| AI | New tools for roadmap, review and transition. Prompts gain the ambition, the active phase, the viewed phase and summaries. |
| Reset and delete | `reset_project_progress` is replaced by `project_reset` (two modes, D12). `deleteProject` also removes evidence for every phase. |
| Regressions to guard | Reward idempotency, one open record, journal freeze, schedule tick, 単発 flow, mini-tools, goal notices. |
| Security risks | Direct client writes to XP (existing gap), duplicate transitions, edits to historical rows through RLS, and AI tools trusting `project_id` from model arguments. |

Reused as-is: the timer, the report and analysis pipeline, the inventory rules, `tree-changes.ts`, the proposal-card pattern (`propose_schedule` is the template), `CharacterPickCarousel`, `RiveCharacter`, `CharacterXPBar`, `DatePicker`, `PageShell`, the AppMenu `Sheet` pattern and `errorText`.

---

## C. Proposed architecture [R]

### C1. Phases
New table `project_phases`:

| Column | Notes |
|---|---|
| `id` uuid PK | |
| `project_id` | cascade |
| `user_id` | |
| `position` int | unique per project, deferrable |
| `title`, `description`, `objective`, `completion_criteria` | text with length CHECKs |
| `status` | `upcoming \| active \| completed \| skipped` |
| `review_ready_at` | timestamptz; "Ready for Review" is shown when this is set while the phase is active |
| `origin` | `initial \| manual \| ai \| consolidation` |
| `activated_at`, `closed_at` | |
| `close_outcome` | `advance \| consolidate \| redirect \| complete_project` |
| `reflection` | jsonb, the user's own words, saved as a draft continuously |
| `summary` | jsonb, structured as `{recorded_facts, user_reported, ai_interpretation, recommendations}` |
| `summary_status` | `none \| pending \| ready \| failed` |
| `created_at`, `updated_at` | |

- The partial unique index `one_active_phase_per_project (project_id) where status='active'` prevents two active phases.
- `projects` gains `roadmap_version int` (optimistic lock for every roadmap write) and `expansion_prompts jsonb` (invitation state, C6).
- New `phase_events` log with columns `project_id, phase_id, kind, payload, request_id UNIQUE, created_at`. It serves as the project history and gives **idempotency**: a retried request returns the stored result instead of applying twice.
- "Ready for Review" is a stamp, not a separate status. While a phase is ready it stays the working phase, so the user can keep working, choose Extend, or dismiss the prompt. Showing five UI states (upcoming, active, ready for review, completed, skipped) still satisfies the spec.

### C2. Phase ownership of existing data
- `nodes.phase_id`, `records.phase_id` and `task_journals.phase_id` are NOT NULL, with an FK to `project_phases`.
  - nodes: the phase id comes from the active phase on insert.
  - records: it comes from the node, or from the active phase for 単発.
  - journals: copied from the record.
- Each phase has exactly one root, enforced with `unique (phase_id) where "isRoot"`.
- Schedule items, mini-tools, material links and next-actions inherit the phase through their node or record. Materials, inventory, streak and characters stay project-level.
- Streak, daily focus and XP queries remain project-wide (no change). Journey and stats can be filtered by phase or shown for the whole project.

### C3. Transitions and historical read-only (enforced in the DB)
- `project_phases`, `project_characters` and `phase_events` have **RLS select-only** for the owner.
- All writes go through `security definer` RPCs with `search_path=''`, an explicit `user_id = auth.uid()` check, a `p_expected_roadmap_version` and a `p_request_id`:

| RPC | Purpose |
|---|---|
| `roadmap_create_initial` | Only when the project has 0 phases. Inserts 1–3 phases, activates the first and creates its root node, in one transaction. |
| `roadmap_apply(ops, context)` | Edit, add, delete, reorder or skip **upcoming** phases only. `context` (manual, ai_modify, ai_expansion) decides whether adding is allowed (D2/D3). |
| `phase_activate` | Activates the next upcoming phase when none is active, for example after a reactivation. |
| `phase_set_review_ready` / `phase_save_reflection` | |
| `phase_transition(outcome, reflection, phase_ops)` | Atomic. Refuses if any open record exists. Then: close, activate, insert and apply ops; create the new root; delete **open** schedule items of the closed phase (done items stay); expire next-action drafts; log the event. |
| `phase_set_summary` | Written after the transaction. AI failure never blocks or rolls back the transition. |
| `project_reset(mode, phase_id)` | The D12 design. Evidence files in storage are removed by the server action first, as today with `removeProjectEvidence`, scoped to the affected records. |

- Guard triggers:
  - `nodes`: insert, update and delete are refused unless the node's phase is active. This lets a project-delete cascade through.
  - `records`: inserts into a non-active phase are refused, and so are updates to records of a closed phase, apart from the `reward_redeemed` flag.
  - `material_nodes`: new links to nodes of a closed phase are refused.
  - `complete_task_with_reward` additionally checks that the phase is active.
- Server actions return Japanese errors through the existing `describe*Error` pattern.

### C4. Phase review and readiness
- After every confirmed report, the server computes `phaseReadiness`, a pure function in `src/lib/phases/readiness.ts`. The rule is pending decision D7.
- The first time the phase is ready, it stamps `review_ready_at`, which triggers a one-time prompt. Tree edits that add new unfinished work clear the stamp.
- The review page `/project/[id]/roadmap/review`:
  1. A reflection form, all fields optional and autosaved to `project_phases.reflection`.
  2. 「AIと振り返る」 opens the assistant with a prefilled prompt. The AI reads `get_phase_review_context` and finishes with `propose_phase_transition`.
  3. An outcome card the user approves, which calls `phase_transition`.
- **Manual fallback [R]:** the user can pick an outcome without AI. This covers AI being down and avoids blocking functionality.
- Extend sets the phase back to working and clears the stamp. The tree changes then go through the existing `propose_goal_tree`, canvas preview and save flow.
- Consolidate closes the phase and inserts and activates one AI-drafted or user-written phase right after it.

### C5. AI assistant
- New tools, following the `propose_schedule` pattern: pure `normalize*` shared by the tool and the server action, a card with ticks, and a version atom:
  - read tools: `get_roadmap`, `read_phase` (history: summary, reflection, journey digest), `get_phase_review_context`
  - proposal tools (human-in-the-loop): `propose_phases` (initial / modify / expansion / consolidation drafts) and `propose_phase_transition`
- `get_project_info` returns the ambition and the active phase.
- `fetchGraph`, `propose_goal_tree`, schedule and material tools operate on the **active** phase only. Read tools accept a `phase_id` for history.
- Tools verify that the phase belongs to the project and the user server-side, and never trust model arguments.
- `AssistantPageContext` gains `viewed_phase_id`. The system prompt explains the difference between project, active, viewed and historical phases, and the upcoming roadmap. Historical phases are read-only for the AI.
- New `pendingAssistantPromptAtom`: `Chat` consumes it and calls `sendMessage` with the normal body, which lets pages start discovery, review or expansion conversations.
- Phase summary: `runPhaseSummary` (`src/lib/phases/summary.ts`, `generateText` + `Output.object` through `getStructuredModel`, never throws, same model chain as the report analysis). It sees reflections and AI summaries, never evidence files. A retry button appears while it is pending or failed.
- Prompts updated: the journey analysis and 単発 relevance check get the ambition plus the active phase objective in place of `final_goal`.

### C6. Expansion invitations
- State lives in `projects.expansion_prompts = {boundary_phase_id, shown: {C?,B?,A?}}`.
- The **boundary** is the id of the last planned phase. Appending a phase changes the boundary and makes old fallback invitations obsolete.
- The policy is pending decision D1.

### C7. Characters
New table `project_characters`:

| Column | Notes |
|---|---|
| `id` uuid | |
| `project_id`, `user_id` | |
| `character_id` | catalog |
| `given_name`, `name_changed_at` | |
| `slot` | 1..3, unique per project |
| `is_active` | partial unique index: one active per project |
| `growth_xp` | ≤ `xp_cap` |
| `xp_cap` | XP at the level cap, stamped at acquisition |
| `level` | cache |
| `lifetime_xp` | XP earned while active: tasks plus feeding |
| `received_xp` | Overflow received from another character |
| `overflow_xp` | Spendable balance |
| `version` | |
| `acquired_at` | |
| `evolved_at` | First time the character reached the cap. Never cleared, except by a full reset. Drives D4. |

- Cap = Lv50 (D8).
- The reward `characterFactor` uses the highest growth stage among the project's characters (D13). Its value is recorded in `reward_breakdown.inputs`.

- A CHECK enforces `count ≤ 3` (and so does the RPC).
- New `character_xp_events` ledger: `kind task|feed|transfer_out|transfer_in`, `amount`, `record_id`, `request_id UNIQUE`.
- Award split, done in TypeScript and verified exactly in SQL:
  - `room = xp_cap − growth_xp`
  - `growth += min(x, room)`
  - `overflow += x − min(x, room)`
  - `lifetime += x`
- `projects.character_*` columns are dropped after the move.
- `reward_breakdown` gains optional `characterId`, `overflowXp` and per-character before/after values. Old snapshots stay valid because `asRewardBreakdown` tolerates the new fields.
- The new RPCs:
  - `character_acquire`, gated by D4
  - `character_set_active`, refused while a task is open [R]
  - `character_transfer_overflow`, gated by D5
- Feeding goes to the active character and uses that character's food preferences. The inventory stays project-wide.

### C8. Project lifecycle
- `projects.status` is `active | paused | completed | archived`.
- `project_status_events` records pause intervals.
- RPC `project_set_status` refuses while a task is open.
- Paused, completed and archived block starting tasks, tree edits and transitions. Character management stays available [R].
- Completed and archived projects are listed in a separate dashboard section.
- Reactivation returns the project to active with no active phase. The next upcoming phase is activated, or an expansion invitation is shown.
- "No phases yet" is not a lifecycle state. Project pages show a 「ロードマップを作成」 gate until the first roadmap is approved.

### C9. Preserving the existing architecture
- The route `serverActions.ts` convention, pure tested `src/lib/phases/*` and `src/lib/character/roster.ts`, Jotai atoms in `src/atoms`, and migrations in `supabase/migrations/2026121200000N_*.sql` applied through the Supabase MCP after approval.
- CLAUDE.md and new `docs/phases.md` / `docs/characters.md` will be updated.

---

## D. Product decisions — ANSWERED (2026-12-12)

| # | Decision | Answer |
|---|---|---|
| D1 | Expansion invitations | **Event-based and merged.** Invitations are checked only when a phase activates, never at onboarding. Each level (C, B, A) is shown at most once per boundary, where the boundary is the last planned phase. If C and B become true at the same moment, one dialog is shown. A always appears inside the review of the last phase when nothing follows it. A successful expansion moves the boundary, so the older invitations stop. Result: a 1-phase roadmap gets only A; a 2-phase roadmap gets one dialog when phase 2 starts, then A; a 3-phase roadmap gets C when phase 2 starts, B when phase 3 starts, then A. |
| D2 | Manual expansion ratio | **completed ÷ (completed + active + upcoming) ≥ 2/3, skipped phases excluded.** Inserted phases count once they exist, deleted ones vanish, reordering has no effect. **The manual "add phase" form is always allowed.** AI roadmap edits outside an eligible expansion or a review may not increase the number of upcoming phases. Invitations bypass the ratio. |
| D3 | Phases per expansion session | **The user picks 1–3**, the same picker as onboarding. |
| D4 | Extra character unlock | **One slot per evolution.** `project_characters.evolved_at` is stamped the first time a character reaches the cap and is never cleared. Allowed slots = 1 + count of evolved characters, capped at 3. Switching back to an evolved character, or a reset that lowers its level, never changes the count. |
| D5 | Overflow XP | **Any uncapped character can receive it, and the excess stays with the donor.** Each character has its own spendable overflow balance; lifetime XP never decreases. Transfers are 1:1 to any of the project's uncapped characters (it doesn't need to be active). The amount is limited to the recipient's remaining room, and the rest stays with the donor. Requests are idempotent and version-checked. |
| D6 | Character deletion | **None.** Characters go away only when the whole project is deleted, or through a full reset (D12). |
| D7 | Phase readiness | **All action tasks done.** A phase is ready when every action node is complete; loops count once their repetitions are reached. Your memory is right: the `trg_auto_complete_parent` trigger [V] completes a parent once all its children are complete. It only does that for **non-action** parents and **never the root**; action parents still have to be run themselves. Label nodes with children therefore complete on their own, and label leaves (no children) are ignored. No "optional" flag. Manual review is always available. |
| D8 | Level cap | **Lv50** (44,750 XP with the current curve). The appearance is final from Lv45. The displayed level stops at 50, extra XP becomes overflow, and Lv50 is the unlock trigger. `xp_cap = totalXpAtLevel(50)` from the character's curve. |
| D9 | Ambition term | **夢**. Onboarding heading: 「どんな夢を叶えたいですか？」. The DB column stays `final_goal` (no breaking rename). Only UI text and prompts change. |
| D10 | Existing data | **Dev DB, backfill.** Each project becomes one active phase holding its current tree, records and journals, and its character moves to `project_characters`. Nothing is deleted. Migrations are applied only after plan approval. |
| D11 | Redirect | **Closes the current phase**, which is completed and preserved. The first phase of the approved revised roadmap is then activated. |
| D12 | Reset | Replaces today's reset with two modes, both strongly confirmed and refused while a task is open: **(a) Reset back to the start of phase N** and **(b) full project reset**. Details are in the next section. |
| D13 | Reward character factor | **The highest growth stage among the project's characters.** |
| D14 | Ambition editing and pause | The **夢 is editable in settings**: the lock is removed from the guard trigger and the change is logged in `phase_events` / project history. **Pause freezes the streak and blocks work**: paused days don't break the project streak or count as missed work days (`project_status_events` intervals are fed to `analyzeStreak`). Tasks, tree edits and transitions are blocked while paused; character management still works. |

### D12 reset design (RPC `project_reset`)

**(a) Reset back to the start of phase N**
- N can be the active phase or any completed phase.
- This is a **deliberate exception** to "completed phases can't be reopened" in spec §7.2: N becomes the active phase again.
- Phase N:
  - its tree is **kept** but every node becomes unfinished (loops go back to 0 repetitions)
  - its records, journals (with evidence files), schedule entries, mini-tools, reflection, summary and `review_ready_at` are deleted
- Phases after N:
  - completed or active ones go **back to upcoming**: they keep their title, objective and criteria, and lose their tree (root only), records, reflection and summary
  - skipped phases stay skipped
  - the order is unchanged
- **Task XP and loot from the deleted records are reverted**, using the `character_xp_events` ledger:
  - each amount is taken from the character that received it: its overflow first, then its growth XP, never below 0
  - the cached level is recomputed and may drop
  - items those tasks gave are removed where still held
  - characters acquired since are kept, and `evolved_at` stays
  - XP already moved by a transfer stays with its recipient
  - XP from feeding consumed loot is not reverted (a known limit)
- The project streak is recomputed from the remaining records.
- The expansion boundary is recomputed.

**(b) Full project reset**
- Deletes all phases, records, journals, evidence, history events, the inventory and the mailbox.
- Characters: **the first character is kept at Lv1 with 0 XP and its stamps cleared; the extra characters are removed.**
- The project returns to the roadmap setup state. Materials and settings are kept.

Minor items included as [R], to confirm at approval:
- Characters can't be switched while a task is open.
- Evidence can still be deleted in closed phases (privacy).
- Skipped phases can't be restored to upcoming.
- The active phase's title and objective are locked; changes happen through review outcomes.
- No Playwright: e2e evidence comes from a scripted walk-through in the built-in browser.
- The assistant chat stays in memory only (an existing limit), while reflections are persisted.

---

## E. UI/UX change plan (Japanese UI only) [R]

| Where | Change |
|---|---|
| Wizard goal step (`new-project-goal-form.tsx`) | New heading and copy, from the spec, in Japanese with the D9 term. Textarea instead of input. |
| Wizard complete step | 「ロードマップを作りましょう」. Goes to `/project/[id]/roadmap?setup=1`, which opens the assistant with the discovery prompt (the assistant lives in the project layout). |
| New page `/project/[id]/roadmap` | Ambition header. A vertical timeline of phase cards, each with a status icon and text label (完了 / 進行中 / 振り返り可能 / 予定 / スキップ), so colour is never the only cue. Completed phases are collapsed into a counted group so long histories stay readable. Card actions on upcoming phases: edit, delete, skip with confirmation, ↑/↓ reorder buttons (keyboard-accessible, no drag-only). 「フェーズを追加」 (manual), 「AIと見直す」, 「AIとフェーズを増やす」 (disabled with the reason when not eligible), 「振り返りを始める」. Setup mode: discovery prompt and a manual creation form as a fallback. |
| New page `roadmap/review` | Reflection form (autosave), 「AIと振り返る」, outcome choice, and the transition card. |
| Nav (`project-navigation.tsx`) | New item 「ロードマップ」 after ダッシュボード, with a red dot when a review or invitation is pending. |
| Phase selector | A small fixed pill at top centre in `project/[projectId]/layout.tsx`, next to the AppMenu: 「フェーズ2：○○ ▾」. It uses base-ui Select. The viewed phase lives in the URL as `?phase=` (survives a reload and never changes the active phase). It is only active on tree, journey and roadmap. |
| Tree | Title chip 「ツリー — ○○」. A historical phase shows a banner 「完了したフェーズ（閲覧のみ）」, disables editing and スタート, and has no AI edit. |
| Journey | 「ジャーニー — ○○」, a phase / project-wide toggle for stats and entries, and the phase summary and reflection at the top for closed phases. |
| Dashboard | New `ProjectDashboardPhase` card: current phase, objective, progress, next phase, number of completed phases, and review/expansion actions. |
| Calendar (`/calendar`) | Project filter, then a phase filter. Worked days and records are filtered by `phase_id`. |
| Character page | Roster strip with 3 slots (locked slots show the condition). Active badge plus 「アクティブにする」. 「新しい仲間を迎える」 reuses `CharacterPickCarousel` and the name field. Shows 成長XP / 累計XP / 余剰XP. 「余剰XPを渡す」 dialog with a recipient picker, the amount, and a preview of the recipient's level change. |
| Settings | 夢 becomes editable. Project status: pause, resume, complete, archive. In the danger zone, 「フェーズの最初に戻す」 picks the phase and previews what will be cleared (phases, records and XP to revert), and 「プロジェクトを完全にリセット」 is the full reset. Both require typing the project name, as delete does today. |
| Dashboard project list | Status badges, and completed/archived projects in a collapsible section. |
| Invitations | One `Dialog` with 「AIと話す」 / 「あとで」. Dismissal is stored in the DB. |
| Accessibility | base-ui primitives (focus trap, Esc), `aria-live` for transitions, status text beside icons. Contrast checked against existing tokens. |

---

## F. Implementation sequence (revised for dependencies)

1. **DB foundations.**
   - Migration(s): phases, events, phase ids plus backfill per D10, guards and RPCs; characters roster plus ledger plus backfill; reward RPCs retargeted; lifecycle columns.
   - SQL check scripts in `supabase/tests/`.
   - Typed helpers `src/lib/phases/*`, `src/lib/character/roster.ts`.
2. **Phase-scoped data layer.** Thread the active phase through about 30 call sites. The app keeps working with each project's backfilled single phase, which acts as the regression checkpoint.
3. **Characters roster.** Readers moved to `project_characters`; the active character receives XP. Done early because reward RPCs change in step 1 and every page reads the character.
4. **Roadmap page, selector and historical read-only views** (tree, journey).
5. **Onboarding and initial roadmap:** wizard copy, setup gate, discovery via the assistant, `propose_phases` (initial, 1–3), `roadmap_create_initial`, then first-phase tree generation through `propose_goal_tree`.
6. **Review, transitions and summaries:** readiness, reflection, the five outcomes, `phase_transition`, `runPhaseSummary`.
7. **Lifecycle:** pause, resume, complete, archive, reactivate.
8. **Adaptive expansion:** invitation policy, manual eligibility, expansion sessions.
9. **Calendar, journey and stats:** phase filters and project/phase stats.
10. **Overflow XP and extra characters:** acquisition, transfer, UI.
11. **Hardening:** full regression, security and accessibility pass, docs, CLAUDE.md.

The order differs from the suggested sequence: characters move up (they share the reward RPC migration) and lifecycle moves before expansion (Complete Project and reactivation feed the invitations).

---

## G. Verification plan (per checkpoint)

- **Automated:** `npm test` (existing plus new tests) and `npx tsc --noEmit`/`npm run build` at every checkpoint.
- **New Vitest suites:**
  - `phases/roadmap.test.ts`: ops normalisation, upcoming-only rules, the add limits from D2/D3
  - `readiness.test.ts`: loops, labels, empty tree
  - `expansion.test.ts`: the C/B/A policy for 1, 2, 3 and N phases, boundary changes, the 2/3 ratio with skipped, inserted and deleted phases (AC-19–24)
  - `transition.test.ts`: outcome validation
  - `reset.test.ts`: the pure reset plan (which phases change, the XP revert order of overflow then growth, the level recompute)
  - `roster.test.ts`: award split, cap, overflow, transfer limits, eligibility (AC-25–31)
  - tool tests modelled on `propose_goal_tree.test.ts`
- **SQL checks** (`supabase/tests/phases_check.sql`, `characters_check.sql`, run through `execute_sql` and rolled back):
  - two active phases → error; duplicate `request_id` → same result, no second transition (AC-37)
  - edit or insert in a closed phase → error (AC-14); XP to a closed phase → error
  - another user's JWT claims → no rows and RPC refused (AC-38)
  - 4th character → error (AC-31); double overflow redemption → refused (AC-30)
  - concurrency via the expected version
  - phase reset: XP reverted exactly, `evolved_at` kept, later phases back to upcoming, the tree kept and unfinished
  - full reset: extra characters removed
- **Browser walk-through** (built-in browser, dev server, test account), with screenshots per AC:
  - the full journey from §18 (AC-01–13, 15–18, 32–36, 39)
  - AI failure simulated with a bad `AI_BASE_URL` / missing key (AC-36)
  - reject a proposal (AC-35)
  - reload persistence (AC-39)
- **Regression (AC-40):** task start → timer → report → reward; 単発; mini-tools; schedule tick; materials; feeding; settings; goal notices; existing evals unchanged.
- **Evidence in the final report:** test output, SQL check output, screenshots and the list of ACs not verified.

---

## H. Effort and risk

- **Effort** (focused implementation; rough, ±50%):

| Checkpoint | Days |
|---|---|
| CP1 | 2 |
| CP2 | 2 |
| CP3 | 1.5 |
| CP4 | 1.5 |
| CP5 | 2 |
| CP6 | 2.5 |
| CP7 | 1 |
| CP8 | 1 |
| CP9 | 1 |
| CP10 | 1.5 |
| CP11 | 2 |
| Reset redesign (D12, inside CP7 and CP10) | +1.5 |
| **Total** | **≈ 19.5 days** |

- **Highest rework risk:**
  1. Phase ownership via `phase_id` on nodes and records (everything builds on it).
  2. Moving XP from `projects` to `project_characters` and changing the reward RPCs to security definer.
  3. The level-cap definition (D8), which drives overflow.
  4. Invitation state (D1).
- **Other risks:**
  - The DB guards must not break project-delete cascades or `reset_project_progress`.
  - Small local models handling the new tools: prompts must be tuned and verified with an eval.
  - Chat history isn't persisted, so discovery answers are lost on a reload. Proposals are safe because they are applied only on approval.
  - `achieve_date_goal` stays required at project level even for open-ended ambitions; it is still editable in settings.
- **Phase reset XP revert (D12)** is the most delicate RPC because it interacts with overflow transfers and levels. It is covered by the ledger and dedicated SQL checks.
- **Blockers:** plan approval. Migrations go to the "Grinote" dev DB (D10, backfill) only after approval. I'll show each migration's SQL before applying it.
- **Process:** one commit per checkpoint on a feature branch (not `main`), committed only when you ask.