# Package 01 — Phase foundation and roster migration

**Original checkpoints:** CP1, CP2, CP3. **Suggested model:** GPT-6.2 High or Sonnet Medium for routine work; use higher effort for database and security-critical logic. **Dependency:** approved master plan, approved development DB access. **Outcome:** existing working projects survive the schema change, their working data is phase-owned, rewards and feeding use the new roster, and ordinary use still works. This package is not the entire user-facing phase system.

Read `00_EXECUTION_GUIDE.md` and `IMPLEMENTATION_PROGRESS.md` first. Master reference: §A1–A10, §B, §C1–C3, §C7–C9, D4–D8/D10/D12–D14, §F CP1–3, §G–H. Use targeted verification only; do not repeat Opus's audit.

## CP1 — DB and domain foundations

### 1. Focused preflight and migration preparation

- Confirm branch/status, existing migrations/types, actual current DB identity through Supabase MCP, current schema constraints, open records, and the current reward/reset RPC signatures. Source audit: Next 16 App Router / React 19 / Supabase / Jotai / Vercel AI SDK v7; use those conventions unless actual code differs. The source's inventory counts are point-in-time observations, not values to hardcode.
- Prepare migrations in `supabase/migrations/2026121200000N_*.sql` (use repository-compatible sequencing). Show SQL before applying. Coordinate the CP1–3 cutover so the existing app is not left pointing at missing columns or incompatible RPCs. Prefer additive/staged schema where compatible; otherwise use an approved coordinated dev cutover. No legacy data deletion.
- Preserve a before/after reconciliation of project, root, node, record, journal, material, character and reward balances. Identify legacy reward snapshots that can support D12 reset before changing their format. Do not fabricate history if ledger attribution is unavailable.

### 2. Phase schema and backfill

Implement §C1–C3 exactly: `project_phases` ordered by `position` (deferrable uniqueness); title, description, objective, criteria; status `upcoming|active|completed|skipped`; `review_ready_at` as a stamp; origin, activation/closure timestamps, close outcome, reflection/summary and summary status. `projects.roadmap_version`, `expansion_prompts`; `phase_events` with request idempotency and history. Enforce one active phase per project.

Add and backfill `nodes.phase_id`, `records.phase_id`, `task_journals.phase_id`, then enforce required references and one root at most per phase. Existing projects become a single active phase containing their existing tree, records and journals; preserve IDs, chronology, rewards and settings. Root uniqueness becomes per phase. Upcoming phases do not receive a detailed tree until activation. Maintain `records_one_open_per_project`. Validate project/user/phase consistency, including node parents, record and journal references. Materials and inventory stay project-owned; schedule items, mini-tools, material links and next-actions inherit phase scope from nodes/records.

Implement database contracts in §C3: `roadmap_create_initial`, `roadmap_apply`, `phase_activate`, `phase_set_review_ready`, `phase_save_reflection`, `phase_transition`, `phase_set_summary`. Prepare lifecycle columns and event table (§C8), and the shared reset contract (§D12; complete reset work in CP7/10). Do not expose incomplete endpoints. Apply RLS select-only for the owner on new protected tables and use authenticated, ownership-checked security-definer RPCs with fixed empty search path, explicit version/request checks and appropriately restricted execution grants. Enforce historical mutation restrictions, reward phase restrictions, open-record checks, and idempotency; preserve allowed privacy/evidence and project-delete behaviors from the approved plan. Test unauthorized/direct writes as well as normal client calls. A unique index enforces at most one root; activation/backfill must ensure a working phase actually has one.

### 3. Character schema, backfill and reward contracts

Implement §C7, D4–D8, D10, D13: `project_characters`, slots 1–3 unique per project, one active, independent catalog identity and names, capped growth XP, level cache, acquisition-time XP cap, lifetime/received/overflow XP, version and evolution timestamp. Backfill the existing project character and preserve existing XP/name/level appropriately. Level cap is 50 (44,750 XP on current curve); appearance reaches final stage at 45, but unlock is Lv50. Derive cap using the existing curve rather than hardcoding every character to the observed curve.

Create `character_xp_events` ledger and atomic award split: growth receives up to remaining room, excess becomes overflow, lifetime increases by earned XP. Retarget `complete_task_with_reward` and `commit_inventory` to active character; preserve optimistic concurrency, idempotency, existing reward and food-preference semantics, and protect XP from direct unauthorized writes. Reward `characterFactor` uses highest growth stage among all project characters, not simply the active one. Extend `reward_breakdown` compatibly with character attribution and overflow; old snapshots remain readable. Prepare acquire/activate/transfer contracts; finish user-facing acquisition and transfers in CP10. Preserve project inventory. Legacy `projects.character_*` columns are removed only after all readers/writers migrate and approved cutover succeeds.

### 4. Domain helpers and CP1 verification

Implement typed pure helpers in `src/lib/phases/*` and `src/lib/character/roster.ts`, following existing Vitest patterns. Prepare `supabase/tests/phases_check.sql` and `characters_check.sql` as rollback-only checks. Test schema/backfill reconciliation, one active phase/character, ownership/foreign references, closed-phase guard, reward retries and conflicting expected versions, cap/overflow split and slot bounds. Refresh generated DB types if the repo uses them. Record migration filenames, review/approval state, applied state and exact SQL test results. Run common automated checks. If app cutover is not yet complete, explicitly label CP1 DB preparation or cutover-in-progress; do not describe an incompatible intermediate schema as production-ready.

## CP2 — Phase-scoped data layer

Use master §A2–A7, §B, §C2–C5. Migrate the approximately 30 affected call sites using targeted searches, not a whole-repo redesign.

- `tree/serverActions.ts` (`fetchGraph`, `saveGraphToNodes`), `tree-changes.ts`: active-phase writes, phase-specific reads, phase root title/objective, existing action/loop and protected-node rules preserved. Keep viewed phase distinct from active. Old project-level root assumptions must be removed.
- Task start/onair, timer, `task_report/serverActions.ts`, completion, spontaneous (`単発`), journal and next-action logic: derive phase from authoritative node/record/active phase, reject wrong/closed phases, preserve one-open-record and report freeze. Existing reward writes target the correct active character. Do not confuse `GoalRelevance.phase` with project phases.
- Schedule and mini-tools, navigation, material-node links, tools, calendar data loader, and `src/lib/journey/history.ts`: thread phase identity where needed. Keep project-level reads for streak, daily focus, cumulative XP and aggregate history, not accidental per-phase resets. Keep Materials accessible across phases. CP9 will add final filtering UI and aggregate presentation.
- Update existing AI tool scoping and project information foundations; full discovery/review/expansion tools follow in CP5–8. Existing tools must not mutate a historical phase. Update report/spontaneous relevance context to include ambition and active objective when the relevant data is available. Keep `final_goal` internal column per D9.
- Ensure existing project creation remains usable during this package (new project + character and valid initial/setup state must follow the new contracts). Full new wizard/discovery is CP5. Coordinate any temporary compatibility behavior with existing repo and approved master; no dummy tasks or data loss.

**CP2 checks:** Existing backfilled project tree and task flow work; tasks and journals carry correct phase; cross-phase writes fail; non-action parent completion and finite loops remain correct; project streak and focus totals unchanged; calendar/schedule/spontaneous/materials/mini-tools work. Test historical reads using authorized isolated fixtures, no destructive editing of real user data. Run common tests/build and relevant SQL checks.

## CP3 — Move application to the character roster

Use master §A8, §B, §C7, D4–D8/D13. Locate all approximately 15 readers/writers of `projects.character_*`: wizard, dashboard, onair, task completion, character page, settings, test panel and `src/lib/inventory/server.ts` (`loadInventory`), plus actual discovered references. Move them to roster/active-character helpers and RPCs. Reuse `RiveCharacter`, `CharacterXPBar`, `CharacterPickCarousel` and existing assets. Display correct current character growth/level, use active character preferences for feeding, preserve project-wide inventory. Do not ship the complete multi-character acquisition/transfer UI in this package (CP10). Avoid exposing unverified reset or roster mutation paths.

Complete approved legacy-column removal after proving no live dependency remains and reviewing migration SQL. Verify schema/types, build and dev server against the authorized dev DB. If a legacy cleanup migration is blocked, retain compatibility safely, record precisely what remains and do not claim the cutover complete.

**CP3 checks:** backfilled character retains data, task XP and feeding target correct character, duplicate rewards rejected/idempotent, growth cap and lifetime/overflow accounting correct; highest-stage factor tested; old reward snapshots load. Run regression on create/open project, tree, timer → report → reward, feeding, settings, schedule, spontaneous and materials. Test DB authorization. Record real browser screenshots and commands.

## Package 01 exit gate

- Approved migration(s) applied to correct dev target; no unexpected data loss; reconciliation and SQL results attached.
- App and DB contracts match; existing project workflows work; phase-specific storage, protected history, shared Materials and roster-based rewards verified.
- All relevant automated checks pass, or record failures as blockers (do not pass the gate with a critical failure).
- Update progress document with actual changed paths/RPC contracts, compatibility cleanup, migration status, known limitations and exact CP4 start point. Prepare commit; commit only if approved. Do not start Package 02 before the gate is met or Oscar explicitly accepts a documented noncritical risk.

## Launch prompt

> Execute Package 01 of the Grinote phase upgrade using `docs/phase-upgrade/01_FOUNDATION.md`, `00_EXECUTION_GUIDE.md`, `IMPLEMENTATION_PROGRESS.md` and the referenced sections of `MASTER_IMPLEMENTATION_PLAN.md`. I want implementation, not a new plan. Use focused preflight only, follow CP1–3 in order, use Supabase MCP against the authorized dev DB and run the dev server/browser for real verification. Present each migration SQL for approval before applying it. Preserve existing data and follow the approved master decisions; ask only about material blockers or pending approvals. Stop at the verified package gate, update progress and do not implement Package 02.
