# AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"Grinote" MVP: a goal-tracking app. Each project has a goal tree (a React Flow graph of tasks), materials (files and memos), a timed "on air" work session, a task report + journey timeline (reflections, AI effort review), and a growth character (Rive animations) that levels up as tasks are completed. An AI assistant drawer can read the project and its journey and propose additions to the goal tree. The UI text is Japanese only (MVP 8.7; see the MVP 8.7 section).

## Commands

- `npm run dev`: dev server on http://localhost:3000
- `npm run build` / `npm run start`
- `npm test`: Vitest unit tests (`src/**/*.test.ts`, node env, `@/` alias via `vitest.config.ts`). No lint script. Use `npm run build` (or `npx tsc --noEmit`) to type-check.
- `npm run eval:tree`: slow model eval (`scripts/eval-tree-agent.eval.ts`, `vitest.eval.config.ts`) that runs scripted tree-edit requests against local Ollama models with a fixture graph. `EVAL_MODELS=a,b` limits models, `EVAL_OUT=path.json` writes the report. Not part of `npm test`.
- `npm run eval:journey`: same setup for the task report analysis (`scripts/eval-journey.eval.ts`: effort, failure-but-tried, streak farming, prompt injection, clarify cases).
- `npm run items:icons`: renders the item PNGs in `public/items/` from `scripts/items/glyphs.mjs` (sharp, `node --experimental-strip-types`; `--keep-existing` renders only missing ones).
- `.npmrc` sets `legacy-peer-deps=true` because `use-undoable` declares only React 17/18 peers. Keep it.

Env vars (in `.env*`, which is gitignored): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `GEMINI_API_KEY` (Google AI Studio key for Gemini; without it Gemini is hidden and GPT-OSS becomes the default), `AI_BASE_URL` (default `http://localhost:11434/v1`, Ollama), `AI_API_KEY`, `TAVILY_API_KEY` (web_search tool), `SUPABASE_SECRET_KEY` (server-only secret key for the account lookups; never `NEXT_PUBLIC_`), optional `JOURNEY_AI_MODEL` (report analysis model, default `DEFAULT_MODEL`), optional `JOURNEY_EVIDENCE_MODEL` (Gemini model for report evidence).

## Stack notes

- Next.js 16 App Router + React 19, with the React Compiler on (`reactCompiler: true`). Server Actions body limit is 1gb for media uploads.
- Middleware lives in `src/proxy.ts` (`export function proxy`), the Next 16 name for it, not `middleware.ts`. It refreshes the Supabase session on every route.
- Tailwind v4 (CSS-only config in `src/app/globals.css`) and shadcn with the `base-nova` style on `@base-ui/react`, not Radix. Generated primitives go in `src/components/ui`. There's an extra `@videojs` shadcn registry; its components are in `src/components/videojs`.
- Path alias: `@/*` → `src/*`.
- No autocomplete: every text input is forced to `autoComplete="off"` (+ password-manager ignore flags) by `NO_AUTOFILL` (`src/lib/no-autofill.ts`), spread inside `ui/input.tsx`, `ui/textarea.tsx`, `ui/combobox.tsx`, `ui/questionnaire.tsx` and `ui/duration-field.tsx`. Any new raw `<input>` / `<textarea>` must spread it too; never pass another `autoComplete` value.
- State: Jotai atoms in `src/atoms`.

## Architecture

### Supabase clients (`src/utils/supabase/`)
- `server.ts` `createClient()`: for Server Components and reads. Its `setAll` is a no-op.
- `actions.ts` `createActionClient()`: for Server Actions that write or change auth. It writes cookies.
- `client.ts`: browser client. `middleware.ts`: used by `proxy.ts` (also holds unverified users at `/verify`). `admin.ts` `createAdminClient()`: server-only, secret key, used only by `src/lib/account/lookup.ts` and admin auth calls.
- Auth guards: `redirectIfNotAuthenticated(path)` (the full account gate: login → `/verify` → `/welcome`) / `redirectIfAuthenticated` in `src/utils/`, called from layouts.
- Tables in use (MVP 8.6 added `projects.last_opened_at`, `nodes.suggested_timer`, journal status `skipped`; `supabase/migrations/20261205000001_mvp_8_6.sql`): `projects`, `nodes`, `materials`, `material_nodes`, `records` (with `timer` jsonb), `record_mini_tools`, `task_journals`, `next_actions`, `schedule_items`, `project_inventory`, `inventory_events`, `reward_mailbox`, `profile`, `account_security`, `characters`. RPCs: `reset_project_progress`, `complete_task_with_reward`, `commit_inventory`, and the service-role-only `account_login_email` / `account_email_in_use` / `account_username_available`. Storage buckets: `materials_media` (public), `journey_evidence` (private), `avatars` (public). There's no full schema in the repo; changes since the project settings feature are kept as SQL files in `supabase/migrations/` (applied through the Supabase MCP or the SQL editor).

### Accounts (MVP 8.5)
Full details and the Supabase setup are in `docs/account-system.md` (auth settings: `scripts/supabase-auth-config.ps1`).
- Supabase Auth only: email + password with confirmation, Google and X (`x`, OAuth 2.0) via `signInWithOAuth` / `linkIdentity` (browser, PKCE) → `/auth/callback`; every auth email links to `/auth/confirm` (`verifyOtp` with `token_hash`). Never build a custom token or mail flow.
- Login takes a username or an email (`@` decides); usernames resolve on the server (`account_login_email`). Signup: username, email, password ×2 → `/verify`.
- Gate (`accountGate` in `src/lib/account/rules.ts`): signed in → verified (`email_confirmed_at`, or a Google / X identity; unverified sign-in is allowed by `mailer_allow_unverified_email_sign_ins`) → has a username. `redirectIfNotAuthenticated` applies it; the proxy redirects unverified GETs to `/verify` and answers 403 to anything else (`isVerifyExemptPath`).
- One email per account: `account_email_in_use` checks main, pending and identity emails; `/auth/callback` unlinks a conflicting linked identity or deletes a just-created OAuth user.
- `/account`: photo (`avatars/{user_id}/…`, inherited from Google / X when empty), username (once a month, DB guard `profile_guard`), email (verified, once a week), linked Google / X, notification email (one of the linked emails) + on/off, gender / bio / birthday, password (reset email, once a week). The weekly email / password limits are app-only (`account_security` stamps written by triggers on `auth.users`).
- Code: `src/lib/account/` (`rules.ts` + `schemas.ts` pure and tested, `data.ts`, `lookup.ts`, `errors.ts`), routes `(auth)/`, `(gate)/verify|welcome|reset-password`, `auth/confirm|callback`, `account`, components `components/auth/`, `components/account/`.
- App menu: `components/navigation/app-menu.tsx` (top-right, right `Sheet` with the 7 Figma rows from `drawer-items.ts`; unbuilt rows toast `準備中です`; ログアウト in the footer), mounted by `app-menu-mount.tsx` (through `layout/global-shell.tsx` on dashboard / calendar / account) in the dashboard, calendar, account and project layouts. The signed-out menu is `components/auth/auth-menu.tsx`. Links use `useHasUnsavedChanges` / `confirmLeave` (`src/hooks/use-has-unsaved-changes.ts`), shared with `project-navigation.tsx`.

### Materials
See `docs/materials-and-tree.md` for `materials` pinning, `material_nodes` cascade rules, `MaterialViewer`, memo image paths, unsaved memo tracking, root-node restrictions, and bulk creation.

### Project settings
See `docs/project-settings-and-calendar.md` for editable/locked fields, `buildSettingsPatch`, `projects_guard_settings`, `reset_project_progress`, `deleteProject`, `DurationField`, and `work_days`.

### Project colors and calendar
See `docs/project-settings-and-calendar.md` for `PROJECT_COLORS`, `last_opened_at` ordering, and `/calendar` weekly/day-panel rules.

### Route conventions
Each route folder keeps its own `serverActions.ts` (`"use server"`, Supabase access) and `clientActions.ts` (client-only helpers) next to `page.tsx`. Shared domain types in `src/types/*.ts` (e.g. `Project`, `Character`) are mostly **ambient globals**, not exported, so they're used without imports.

Main routes: `(auth)/login|signup`, `dashboard` (project list), `project/new/{goal,details,character,complete}` (a wizard whose state lives in `new_project_atom`), `project/[projectId]/roadmap-counselling`, and `project/[projectId]/(ready)/{dashboard,roadmap,tree,schedule,materials,onair,task_report,task_complete,journey,character,settings,spontaneous}` (the `(ready)` layout redirects to the counselling page while the roadmap is empty). `project/[projectId]/layout.tsx` loads the project, then mounts the navigation, the tutorial panel, and the assistant (`ChatProvider` + `AssistantDrawer`).

Phases (see `docs/phases.md`): every phase the user writes or edits is AI-scored (70+ and a signed token to save; the AI's own `propose_phases` drafts are not scored since MVP 9.1.2 and carry unscored approval tokens, only user edits are scored; the counselling page has its own non-persisted `ChatProvider`, independent of the drawer; read-only text hides line-end periods through `src/lib/text/trailing-period.ts`; caps 10 score / 3 judge runs per project per day), phase moves need the AI judge's token, adding needs a completed phase, upcoming phases can't be viewed (picker cookie `grinote-phase-<id>`), skipped phases can be restored, and the assistant ⋮ menu exports PDF / clears / saves chats (`saved_chats`, max 3).

### Goal tree
See `docs/materials-and-tree.md` for React Flow client (`flow-client.tsx`), `saveGraphToNodes`, `newNodeId(taken)` (never `crypto.randomUUID()`), and root/parent domain rules.

### AI assistant
See `docs/ai-assistant.md` for `/api/chat` (`streamText`), Gemini/Ollama fallback chain, tool registration (`src/tools/index.ts`), `propose_goal_tree` / `propose_materials` / `propose_project_settings`, `inspect_material_file`, `request_material_upload`, `originalMessages` deduplication, and stall/error fallbacks.

### Task report and journey (MVP 4.0)
Full details, including the evidence feature, are in `docs/journey-system.md`.
- Record status flow: `active` ⇄ `paused` → (完成, `finishTask`) `reviewing` → (confirm) `completed`, or `abandoned`. `reviewing` means the timer is stopped and the report is pending, with no XP yet. `records.ended_at` is when 完成 was pressed; streak days and `completed_at` use it. At most one open record (`active`/`paused`/`reviewing`) per project, enforced by a unique index. A pending report blocks starting tasks, tree edits, settings and reset (`getPendingReport`).
- `task_journals` (1:1 with `records`, cascades with it) holds:
  - a task snapshot
  - the 3 reflections
  - `clarifications` (`[{round, question, answer, skipped}]`)
  - `analysis` (`JourneyAnalysis`, with the reflections it was based on, written back on confirm), `ai_score`, `analysis_status` (`draft | analyzing | needs_clarification | analyzed | failed | skipped | confirmed | confirmed_without_ai`), and the limits (3 analyses per record in total, 2 clarification rounds)
  - `evidence` (`EvidenceItem[]`, ≤ 3 files) and `verification`
  `finishTask` creates it with the task snapshot (the reward uses its estimate). The insert guard forces an empty draft; the update guard freezes confirmed journals; only `complete_task_with_reward` confirms them. Journal queries are in `src/lib/journey/journal-db.ts` (optimistic `updated_at` check, `recoverStaleJournal` for interrupted runs).
- `task_report/serverActions.ts`: `analyzeReport` → `runJourneyAnalysis` (`src/lib/journey/analyze.ts`: `generateText` + `Output.object` through `getStructuredModel`, `temperature: 0`, never throws). `confirmReport` → `awardTaskCompletion`. `resumeWork` returns the record to `paused` and keeps the analysis. Once analysed, a record always keeps a usable analysis, so it can't get stuck. After a failed analysis the user may claim without AI (score null, ×1.00).
- The whole report is optional (MVP 8.6, `reportSchema()`). An empty one (no answers, no files, `isReportEmpty`) is sent with 何も書かずに提出: `submitEmptyReport` sets the journal to `skipped` with `ai_score = 0` (no model call), then `confirmReport`. `journalToAiReview` gives `{ score: 0, source: "skipped" }` (×1.00), the RPC checks both scores are 0 and confirms it as `confirmed_without_ai`; the journey shows レポート未記入（スコア0） (`isEmptyReportJournal`).
- The score is effort-focused: relevance 30 + attempt 40 + seriousness 30. The parts are clamped and **summed in code** (`normalizeAnalysis`); verification is set in code (`evidence` only when the model reported on a file it really got). Reflections go to the model inside `<user_…>` tags as data. Keep the prompt (`src/lib/journey/prompt.ts`) and the zod `.describe()` texts consistent.
- Journey page: `getJourney` → `loadJourneyEntries` + `computeJourneyStats` (total work time, completed tasks, current/longest streak via `computeCurrentStreak`/`computeLongestStreak`, start day). The page (`journey-screen.tsx`, UI migration Slice 3) shows slanted cards (`toJourneyCard`, `src/lib/journey/card.ts`) that follow the diagonal while scrolling, and a two-page right panel: `概要` (tiles) and `タスク詳細` (`journey-entry-detail.tsx`, rendered on the server for every entry). Records before 4.0 have no journal and show 旧バージョン.
- Assistant: `list_journey` / `read_journey_entry` (`src/tools/`) return reflections and AI summaries, **never evidence**. The analysis prompt also gets the last 5 AI summaries (`toHistorySummary`).
- The dashboard 記録一覧 dialog was removed; the dashboard links to the journey and to a pending report.

### Report evidence (MVP 6.5)
- Up to 3 photos / videos / audio files per report (`src/lib/journey/evidence.ts`: `EVIDENCE_LIMITS`, `validateEvidenceFile`, same checks on client and server). Reflections and files are both optional and both recommended (レポートの充実度 indicator).
- Private bucket `journey_evidence`, path `{user_id}/{project_id}/{record_id}/{evidence_id}.{ext}`, signed URLs (`evidence-db.ts`). Upload via the server action `uploadEvidence`; `next.config.ts` sets `proxyClientMaxBodySize` because `proxy.ts` buffers bodies (10 MB default).
- Only Gemini sees media (`evidence-model.ts`: Files API via `uploadFile`; `JOURNEY_EVIDENCE_MODEL` optional). No key → uploads disabled. Gemini failure → text-only analysis with files 未分析 (evidence-only → the run fails). Per-file reports are `analysis.evidence` (+ `evidenceSummary`); `modelEvidenceAnalysisSchema` is used only when files are attached.
- Uploads need a run left; confirming is refused while a file uploaded after the analysis is unanalysed (`evidenceAddedAfterAnalysis`). After confirm, the journey can delete files (`deleteJourneyEvidence`): the `task_journals_guard` lets a confirmed journal lose evidence items and nothing else. Reset / project delete / node delete remove the files (storage isn't cascaded).

### Work timer (MVP 4.5)
See `docs/work-timer.md` for the 4 timer modes, `records.timer` state machine (`applyTimerEvent`), session/break/pause rules, `getTimerSuggestion`, and on-air UI.

### MVP 8.7 (polish release)
See `docs/mvp-8-7.md` for `profile.self_identity`, `TUTORIAL_ENABLED = false`, `components/ui/date-picker.tsx` (never `<input type="date">`), `GoalNoticeWatcher`, questionnaire 「その他」, `label-combobox.tsx`, wizard defaults, auth form hints, and Japanese-only `errorText()` / `zod-locale.ts` conventions.

### 単発タスク (MVP 8.8)
See `docs/spontaneous-tasks.md` for nullable `records.node_id` / `records.spontaneous`, `canStartSpontaneous`, HMAC pre-check token flow, report/rejection rules, and editable-tree behavior.

### ミニツール (MVP 8.9)
Counter, calculator and mini timer while a task is on air. Full details in `docs/mini-tools.md`. Migration `supabase/migrations/20261211000003_mini_tools.sql` (applied through the Supabase MCP).
- **Storage:** table `record_mini_tools` (PK `record_id`, cascades with the record): `counter`, `calculator` `{ opens, calculations }`, `timer_runs` (newest 20). It is separate from `records` on purpose: `records.updated_at` guards the work timer's optimistic check, so counter clicks written there would break timer actions. RLS lets the owner write; the guard trigger `record_mini_tools_guard` allows it only for the owner's own `active` / `paused` record (frozen from `reviewing`). Known limit (like `ai_score`): the owner can write their own values, fine because it is context for the AI, never a reward input.
- **Own tools only:** the calculator and timer are floating windows (a web page can't launch OS apps). Pure logic in `src/lib/mini-tools/` (`calculator.ts` reducer, `timer-state.ts` timestamp-based timer, `schema.ts`, `counter-question.ts`, `stored.ts`), all unit-tested. Server: `actions.ts` (`getMiniToolsState`, `saveMiniToolsUsage`), `data.ts` (`loadMiniToolsForRecords`).
- **Client:** `MiniToolsProvider` (mounted in `project/[projectId]/layout.tsx`, so the windows show on that project's pages only) follows the project's open record like `GoalNoticeWatcher`; no open record = every window closes and the local state is cleared. Counter: optimistic, debounced save, `flush()` (called by `onair-screen.tsx` `complete()` / `abandon()` before `finishTask` / `abandonTask`). Window / calculator / timer state lives in localStorage `grinote:mini-tools:{recordId}`; `react-timer-hook` only ticks, the stored timestamps are the truth. `MiniToolsLayer` is a `<body>` portal (calculator z 1000, timer z 1001, above dialogs and toasts); a `MutationObserver` strips the `inert` / `aria-hidden` marks base-ui puts on other body children while a modal is open, so the windows stay clickable and don't close the dialog. Use `useMiniTools()`; `ShortcutSlotsBar` (`mini-tools/shortcut-slots-bar.tsx`: カウンター / 電卓 / タイマー / 資料) is the tile row on the on-air panel.
- **Report:** `analyzeReport` asks a code-forced question (`COUNTER_QUESTION(n)`, clarification `topic: "counter"`) when counter > 0 and the report isn't empty, before any model call (no run spent; `modelRoundsOf` keeps the model's 2 rounds). `AnalysisPromptInput.miniTools` adds the 「Mini tools」 prompt section + `MINI_TOOLS_PROMPT_SECTION`; keep both and the zod `.describe()` texts consistent. An empty report never gets the question.
- **Journey:** `JourneyEntry.miniTools`, the 「ミニツール」 line (`journey-mini-tools.tsx`), `read_journey_entry` → `mini_tools`.

### Next action (MVP 5.5) — disabled
Full details are in `docs/next-action.md`.
- **Disabled since MVP 8.6:** `NEXT_ACTION_ENABLED = false` (`src/lib/next-action/config.ts`) hides every entry point (task_complete prompt, dashboard card, tree prompt/highlight, calendar plans) and makes `loadNextActionSummary` / `markNextActionProgress` / `afterTreeSave` no-ops. Code and data are kept; flip the flag to restore it.
- The AI suggests what to do next from **existing startable nodes** only (`buildCandidates` in `src/lib/next-action/candidates.ts`, same rule as `startTask`). It never adds nodes. Plan kinds: `progress` (one task) and `practice_progress` (a loop practice plus a one-time task). The model answers with short keys (`c1`…). `normalizeNextAction` maps them to ids and enforces the rules, and `resolveScheduledFor` decides the day (the user's choice wins: next work day / today / AI decides).
- Generation is `runNextActionGeneration` (`generate.ts`). It uses the same model chain as the report analysis and never throws. The prompt (`prompt.ts`) reads the tree outline, today's focus vs `daily_time_goal`, work days, and the last 5 journey summaries, with user text in `<user_…>` tags. Keep it consistent with `schema.ts`.
- `next_actions` table: the current plan is the latest `saved` row, and there's one open `draft` per project. A draft allows 1 + `NEXT_ACTION_MAX_REVISIONS` (3) generations, then save (as is or edited) or reject. Server actions are in `src/lib/next-action/actions.ts`. Reads for server components are in `data.ts` (`loadNextActionSummary` never throws). `resolvePlan` marks items ok/done/missing/blocked/completed (stale).
- Triggers:
  - The task_complete page (`NextActionPrompt`) auto-opens on the first view.
  - A tree save with changes asks only when there's no plan or it's finished/stale (`afterTreeSave`).
  - Both automatic prompts also need the schedule gate (`loadNextActionSummary().scheduleGate`, see the schedule section).
  - The dashboard has a manual entry point (never gated; it shows a hint when the schedule covers the day).
  - `confirmReport` → `markNextActionProgress` ticks finished items (best-effort).
- UI:
  - `components/next-action/` (dialog, plan, editor).
  - Dashboard card `project-dashboard-next-action.tsx`, with スタート → `/onair?nodeId=`.
  - Tree highlight `nextActionHighlightAtom`. It's display only and never saved.
  - Calendar day panel: the plan of the focused day (`buildDayPanel`). Past unfinished plans carry over to today.
- `reset_project_progress` deletes the project's `next_actions`.

### Schedule (MVP 6.0)
Full details are in `docs/schedule.md`.
- User-defined: on `/project/[id]/schedule` (navbar カレンダー icon) the user assigns tree tasks to days. No AI generation button; the assistant can read it (`list_schedule`) and draft changes (`propose_schedule`, review card applies ticked items via `applyScheduleChanges`).
- `schedule_items` (one row = one planned session, `node_id` cascades). Rules in `normalizeScheduleOps` (`src/lib/schedule/normalize.ts`, unit-tested) and the DB trigger `schedule_items_guard`: any open action (also one waiting for subtasks), one-time once, loops `completed + open ≤ required`, today or later up to the target date, done entries frozen (RLS delete `done_at is null`). Over the daily goal / non-work day = warning only.
- Completion: the trigger `records_tick_schedule` stamps one open entry of the node when a record becomes `completed` (inside `complete_task_with_reward`): today's first, else the oldest overdue, else the next future one.
- Entry states `open | overdue | done | stale`. A past unfinished entry is `overdue`: it stays on its day as 未完了 and is never moved to today silently. The carry-over dialog (`components/project/schedule/carry-over-dialog.tsx`, schedule page + project dashboard) lets the user send each one to today / another day / remove it (`applyScheduleChanges`); 後で hides it for the browser session. task_complete no longer lists today's remaining entries (removed in UI migration Slice 6, Q127).
- `src/lib/schedule/`: `rules.ts`, `days.ts`, `normalize.ts`, `gate.ts` (pure), `data.ts` (server reads, `loadScheduleView`, `loadScheduleGate`), `actions.ts` (server actions), `errors.ts`.
- Next-action gate (`scheduleGate`): automatic prompts only when today has no unfinished entries, or the next day has none (today while the daily goal isn't reached, else the next work day).
- Dashboard (Slice 3): the 今日の予定・スケジュール pop-up from the today row of the week list (`dashboard-week-list.tsx`, with `単発タスクを始める`) and `予定 残りN` on the rows.
- Tree: nodes with pending entries today get a violet outline + `今日` badge (`todayHighlights` → `scheduleTodayHighlightAtom`, display only, reloaded after a save and on `scheduleVersionAtom`). Calendar: focused-day panel. Assistant page context `schedule` (+ `day`).

### Rewards / XP
Full details are in `docs/reward-engine.md`, and the AI placeholder is covered in `docs/ai-review-integration.md`.
- Task XP follows the Reward Engine v1.1 formula (v1.0 + `effectFactor` from enhancement items): `calculateTaskReward` in `src/lib/rewards/engine.ts`. All constants are in `src/lib/rewards/config.ts` (`REWARD_CONFIG`, `REWARD_FORMULA_VERSION`, `REWARD_DAY_TIMEZONE`, `LEVEL_XP_REQUIREMENT_SCALE`). The spec acceptance tests are in `engine.test.ts`.
- XP is awarded once, on the server, when the task report is confirmed. `confirmReport` → `awardTaskCompletion` (`src/lib/rewards/award-task.ts`) → RPC `complete_task_with_reward` writes the record, node progress, XP, level, streak, the inventory + `records.loot` and the journal confirmation in one transaction. It needs a `reviewing` record with an analysed (or failed) journal. It's idempotent (an already completed record awards nothing), and an `xp_conflict` / `inventory_conflict` means the reward is recomputed. The task_complete page never writes XP. `markRewardShown` only sets `reward_redeemed` ("animation shown").
- `records.reward_breakdown` (`TaskRewardBreakdown`, `src/lib/rewards/breakdown.ts`) snapshots the inputs, factors, config, and the XP/level before and after. `TaskRewardBreakdownCard` renders it. Never recompute past rewards.
- Streak rules are in `src/lib/rewards/streaks.ts`. The project streak is work-day aware and saved to `projects.streak`. The task streak counts today's earlier completions and is reset by an abandoned task. Both use the Tokyo day.
- `src/lib/rewards/ai-review.ts` reads the analysed journal (`journalToAiReview`): `source: "ai"` with the score, model, conclusion and verification, else `null` (factor ×1, shown as AI分析なし). The RPC checks that the snapshot score matches `task_journals.ai_score`. Never present a simulated score as an AI review.
- Other XP gains (feeding, mailbox) go through `commitInventoryChange` → RPC `commit_inventory`. Never write `character_xp`/`character_level` directly from the client.
- The project streak used for rewards is the effective streak (`analyzeStreak`, with streak restores from enhancement items).

### Inventory (items, MVP 7.5)
Full details and the guides for adding items and characters are in `docs/inventory-system.md`.
- Items (foods, ingredients, recipes, enhancements, discoveries) are in `src/lib/inventory/catalog.ts`; every number is in `config.ts` (`INVENTORY_CONFIG`). Rules are pure and unit-tested: `feeding.ts` (XP, per-category saturation), `loot.ts` (`buildTaskLoot`, special cases in `resolveGrants`), `effects.ts`, `mailbox.ts`, `state.ts` (`InventoryState`, tolerant `parseInventoryState`, lazy hourly decay).
- One jsonb document per project: `project_inventory.state` + `version`. Writes: `commitInventoryChange` (`server.ts`) → RPC `commit_inventory` (version + XP check, events, mailbox, claim), or `complete_task_with_reward` at report confirm (`award-task.ts`). Server actions in `actions.ts`; reads in `data.ts` (`loadInventoryView`, `loadInventorySummary` never throws).
- `records.loot` (`TaskLoot`, `asTaskLoot`) is a snapshot: never recompute. Duplicate recipes add `bonusXp` to the task XP (`breakdown.bonusXp`).
- Choices go to `reward_mailbox` (task_complete auto-opens them; navbar red dot on キャラクター). Bump `inventoryVersionAtom` after any write.
- Item icons: `public/items/<kind>/<key>.png`, generated by `npm run items:icons` from `scripts/items/glyphs.mjs` (`catalog.test.ts` checks they exist).
- `/test` is the simulation panel (dev or `ENABLE_TEST_PANEL=1`, else 404; `src/lib/inventory/test-actions.ts`).

### Assets
Characters (4, same rig, different food preferences) are rows of `characters` with `preferred_foods`, `disliked_foods`, `rive_model`, `rive_stage_levels` and `thumbnail`. Rive files: `public/character/rive/<rive_model>/stage<N>.riv` (state machine `Stage`, triggers idle/working/happy/fail/encouraged/flexing/evolve; `RiveCharacter` takes `level` and plays `evolve` when the XP bar crosses a stage). Thumbnails: `public/character/thumbnail/` via `characterThumbnail`. Level logic is in `src/lib/character/level.ts`, the single source for both server and client:
- Total XP is authoritative, and `character_level` is a cache written by the server.
- The curve is `growth_step × LEVEL_XP_REQUIREMENT_SCALE`.
- `getGrowthStage` gives the reward growth stage; `getRiveStage(level, rive_stage_levels)` picks the `.riv` file.
- `planXpGain` gives the animation segments that `CharacterXPBar` plays (`onLevelUp` hook, スキップ button).

`src/hooks/useCharacterLevel.ts` is a thin client state hook over it and saves nothing.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
