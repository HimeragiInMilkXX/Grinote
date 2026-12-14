# Grinote — Implementation progress and handoff

Initial state from supplied source: D1–D14 answered; plan approval pending; no code or DB changes made. This document was initialized when splitting the plan, not from independent repo inspection. Update from actual evidence before starting.

- Plan: Package 01 execution authorized by the user. The Package 01 contracts in the master plan remain the specification.
- Feature branch: feature/adaptive-phase-foundation at a9c7e9c. Durable checkout: E:/FYP Plan/mvp/.claude/worktrees/adaptive-phase-foundation. The original Git metadata is read-only, so the independent feature checkout uses its baseline objects.
- Dev DB: Grinote (kjlpoyddisxfdpdmweob), matched to the app configuration and explicitly confirmed by the user for inspection and verification. Migration application requires separate approval.
- Active package: 03 on Grinote development
- Current checkpoint: CP10 roster, overflow and both D12 reset modes verified on development.
- Handoff: migration 09 is applied to Grinote development. CP11 ordinary local build and corrected model evaluations completed. AC-36 remains partially verified. Checkpoint commit and production deployment await approval.
- Dev server: npm run dev from the durable feature checkout served http://localhost:3000 for the authenticated walkthrough.
- Build limitation: Package 01 passed with temporary font fixtures. Package 02 production output is unverified. The ordinary build hit Google Fonts DNS failures and the final Webpack retry also hit a generated output directory write error.

| Checkpoint | Package | Status | Verification evidence / remaining work |
|---|---|---|---|
| CP1 DB foundations | 01 | Verified | Four approved development migrations. Phase and roster reconciliation and rollback fixtures passed. |
| CP2 Phase-scoped data layer | 01 | Verified | Browser and SQL regressions passed, including spontaneous tasks and read-only history. |
| CP3 Character roster | 01 | Verified | Legacy columns removed. Roster rewards, feeding, project settings and legacy reward rendering verified. |
| CP4 Roadmap and history | 02 | Implemented; primary path verified | Browser upcoming management, keyboard order, view persistence and completed read-only history. SQL checks for protected history and write versioning. |
| CP5 Onboarding and initial roadmap | 02 | Implemented; primary path verified | Proposal-tool and SQL checks for 1–3 phases. Browser AI discovery, rejected draft, approved edited draft, saved Tree, and manual fallback. |
| CP6 Review and transitions | 02 | Implemented; primary path verified | All five outcomes passed SQL and browser. AI transition rejection kept the active phase. Reflection and automatic readiness dismissal survived reload. A simulated failure on the dedicated QA phase was successfully retried in the browser. |
| CP7 Lifecycle and reset foundation | 02 | Implemented; verified within scope | Browser dream edit, pause, resume, completion, archive and reactivation. SQL and pause/reset tests pass. |
| CP8 Adaptive expansion | 02 | Implemented; primary path verified | SQL 1/2/3 scenarios, merge, dismissal and boundary refresh. Browser C, B, A, manual threshold, approval and rejection. |
| CP9 Calendar/Journey/stats | 03 | Implemented; functionally verified | Phase and project filters, scoped reports and historical views. Authenticated browser and read-only database reconciliation passed. |
| CP10 Extra characters/overflow/reset | 03 | Implemented and verified on development | Roster, overflow, both reset modes, and successful synthetic evidence cleanup passed browser and SQL checks. Storage failure recovery was not induced. |
| CP11 Hardening/final report | 03 | Development and local verification complete | Full unit, type, database and browser checks passed. Local production build succeeded and model limits are recorded. AC-36 remains partially verified. |

## Migration log

| File | Target confirmed | SQL approval | Applied status | SQL test result |
|---|---|---|---|---|
| 20261212000001_phase_foundation.sql | Grinote dev | Explicit approval | Applied through MCP | Backfill counts reconciled and the open timer was preserved. |
| 20261212000002_roadmap_contracts.sql | Grinote dev | Explicit approval | Applied through MCP | Rollback fixture passed. PostgREST record/node and record/journal embeddings have one relationship each. |
| 20261212000003_character_roster.sql | Grinote dev | Explicit approval | Applied through MCP | Nine characters and 8,390 XP reconciled. Roster and reward rollback fixture passed. |
| 20261212000004_roster_cutover.sql | Grinote dev | Explicit approval | Applied through MCP | Zero legacy character columns. Phase, roster, and project settings rollback checks passed. |
| 20261212000005_roadmap_setup.sql | Grinote dev | Explicit approval | Applied through MCP | Wizard ownership, replay and initial counts 1–3 passed. |
| 20261212000006_phase_review.sql | Grinote dev | Explicit approval | Applied through MCP | Readiness, dismissal, five outcomes and summary recovery passed. |
| 20261212000007_project_lifecycle.sql | Grinote dev | Explicit approval | Applied through MCP | Lifecycle, dream history, open-task guards and reactivation passed. |
| 20261212000008_adaptive_expansion.sql | Grinote dev | Explicit approval | Applied through MCP | C/B/A timing, ratio, dismissal and boundary invalidation passed. |
| 20261212000009_project_reset.sql | Grinote dev | Explicit approval | Applied through MCP as `project_reset`, remote version `20261213041825` | Both modes passed pre- and post-application rollback fixtures and disposable browser checks. |

## Checkpoint handoff (append after each verified checkpoint)

- Checkpoint and status (not started / in progress / blocked / verified / accepted risk):
- Actual branch and commit or uncommitted diff status:
- Changed paths and shared contracts:
- DB migrations and reconciliation:
- Commands and actual results (unit/type/build/SQL/browser):
- Acceptance criteria covered; not verified:
- Evidence locations (avoid private data/credentials):
- Approved decisions or deviations (with source of approval):
- Remaining risks/bugs and deferred work:
- Exact safe restart action and dependencies:
- Commit approval/status:

## Package exit gates

- Package 01: complete. Browser, database, unit, and type checks passed. A production build passed with temporary font fixtures. The ordinary networked build remains unverified in this sandbox.
- Package 02: development milestone met. Browser journey and all five outcomes verified, 554 unit tests and eight rollback fixtures passed, and TypeScript passed. Ordinary production build remains unverified. The D12 reset scope is implemented; destructive execution remains deferred.
- Package 03: pending

Do not overwrite history of actual decisions or passed/failed tests. If a session stops midway, record what is incomplete, whether the database is in a compatible state and the exact next recovery action. Keep entries concise to save agent context.

### CP1 preflight

- Supabase MCP baseline: 9 projects, 9 roots, 94 nodes, 77 records, 1 active record, 41 journals, 24 materials, 9 project characters, 4 catalog characters, 8,390 project XP and 3,676 recorded completed-task XP. No mismatched node parents, record owners or journal references.
- Historical XP: 41 positive task rewards have before/after snapshots and 33 positive task rewards have no breakdown. Legacy records report XP totals without roster ledger attribution. Preserve snapshots and defer the reversal policy decision until the reset path can use it.
- Baseline npm test: 45 files, 533 tests passed. The CP1 suite, build, typecheck and rollback SQL tests remain pending.
- No database writes. Worktree changes are uncommitted.
### CP1 phase schema and contract verification

- Both SQL files were applied after separate user approvals. The post-backfill counts matched all baseline counts, with 9 active phases and zero mismatched node/journal references.
- The additive composite FKs initially gave PostgREST two paths for existing record/node and record/journal embeds. The second approved migration restored one relationship per embed and kept the phase constraints.
- Supabase MCP returned "phase checks passed" for the rollback-only fixture. It covered initial and transition replay, stale versions, direct phase writes, different-owner access, duplicate root and active phase, open-task transition refusal, closed-phase writes, and project-delete cascades.
- npm test: 46 files, 537 tests passed after roster helper tests. TypeScript passed on the coordinated changes before the latest cap UI changes. Build and final checks are in progress.
### CP1 roster verification

- Supabase MCP applied the approved roster migration. Nine active roster rows reconcile to nine project characters, 8,390 growth-plus-overflow XP and 8,390 lifetime XP. All catalog IDs, given names, rename timestamps and levels matched. No historical ledger events were invented.
- Supabase MCP returned "character checks passed" for an isolated rollback fixture. It covered the wizard transaction, rename, owner read isolation, service-role reward authorization, award retries, optimistic version conflicts, the 44,750 XP cap, 50 overflow XP, finite loop progress, schedule ticking, mini-tool data and report confirmation.

### CP2 and staged CP3 application verification

- Tree loads and saves, task start and report snapshots, spontaneous precheck tokens, schedule candidates, material node links, journey queries, mini-tools and assistant tools are phase-aware. Project materials, cumulative journey, focus and streak calculations remain project-wide.
- Project readers, settings, the wizard, inventory, reward calculations, feeding and views use roster rows. The app receives growth XP separately from overflow. Task reward snapshots record the roster character ID and overflow. The previous project reset entry point is disabled pending the ledger-aware reset package.
- npm test passed 46 files and 537 tests. TypeScript passed. The ordinary build failed fetching Google Fonts in the restricted shell. npm run build -- --webpack passed using Next's temporary font response fixtures, including typechecking and route generation. No font substitutions were committed to the app.
- Browser testing remains blocked: Next reported Ready, but both browser surfaces timed out on local port 3000. No authenticated browser walkthrough or screenshots were obtained.
- Branch and work in progress are uncommitted. A durable copy is kept under the original repository's ignored worktrees directory. The original working files and user edits were preserved.
### CP3 final cutover verification

- Applied 20261212000004_roster_cutover.sql after explicit approval. The confirmed development database has 9 projects, 9 active phases, 9 roots, 94 nodes, 77 records, 1 open record, 41 journals, 24 materials, 9 active characters, 9 inventories and 8,390 character XP. All baseline counts and balances reconcile. There are zero legacy project character columns.
- The final Supabase MCP runs of phases_check.sql and characters_check.sql both passed and rolled back. The latter also exercised acquisition eligibility, transfer replay, preservation of lifetime XP and switching the active character. The authenticated API role cannot execute the trusted task reward RPC.
- Supabase advisors flagged the authenticated SECURITY DEFINER roadmap RPCs. These are intentionally owner-callable with explicit ownership checks, fixed search paths and restricted grants. The rollback fixture verifies another user cannot read or mutate the roadmap.
- Final checks: npm test passed 46 files and 537 tests. npx tsc --noEmit passed. The full Webpack production build passed with local font fixtures. An ordinary networked build remains unverified because the sandbox could not resolve fonts.googleapis.com.
- To resume, use the durable feature checkout with the confirmed development database and a browser-reachable dev server. Sign in to the test account and exercise create/open project, tree save, timer → report → reward, feeding, settings, schedule, spontaneous tasks and materials. Capture screenshots without personal details. CP4 begins only after the Package 01 gate is met.
- Suggested commit after approval: feat: add phase and character roster foundations. No commit or deployment was made.
### Package 01 completion and handoff

- CP1–CP3 verified on 2026-12-12 JST. All four approved migrations completed the Grinote development cutover. The baseline reconciliation precedes creation of the browser QA fixture.
- Spontaneous-task regression. The pre-check signed the token with the active phase ID. Timer start omitted it from the verification subject and rejected the fresh token. The start action now supplies the server-resolved active phase ID, and `PrecheckTokenSubject` requires it. Project and user scope, the exact draft hash, signature, expiry, schedule gate and open-task gate are enforced. The focused test verifies rejection across phases.
- Browser QA in `Package 01 QA` covered the creation wizard, initial phase and root, tree save, task scheduling and completion, calendar, timer pause and resume, report confirmation, Journey, mini-tools, material linking, and project settings. A regular task awarded 81 XP, the Journey recorded counter 1, and the linked memo and settings edit persisted. Feeding awarded 65 XP and the settings page showed 146 XP.
- The approved spontaneous task started after the fix, completed its timer and report, and awarded 52 XP. Post-run Supabase MCP verification found two phase-matched confirmed journals, one completed schedule entry, one linked material, and 198 growth XP. The ledger held 133 task XP and 65 feeding XP. Screenshots of the tree and both reward views were captured during the browser walkthrough. The QA project remains available in development.
- A backfilled project displayed its existing root, and a pre-upgrade reward snapshot without a roster character ID rendered its original 56 XP and breakdown. The augmented phase rollback check passed automatic non-action parent completion after both children completed and preserved owner read access after transition. Roster and settings rollback checks covered finite loops, reward retries, ownership, cap and overflow, and open-task settings restrictions.
- Final automated results. The focused spontaneous suite passed 30 tests in the durable checkout. The full rerun after the fix passed 537 tests across 46 files, and `npx tsc --noEmit` passed. `npm run build -- --webpack` with temporary local font fixtures passed compilation, typechecking and route generation. The ordinary build previously failed loading Google Fonts, and the resumed DNS probe again returned `ENOTFOUND`. The fixture is outside the app code.
- The changes are uncommitted on `feature/adaptive-phase-foundation`. The former project reset remains disabled until the ledger-aware reset package. Legacy snapshots retain their original XP without inferred ledger attribution. Package 02 started from this verified baseline.

### CP4 Roadmap and history

- Continued on `feature/adaptive-phase-foundation` at `a9c7e9c` in the existing durable checkout. Package 01 and 02 changes remain uncommitted.
- Implemented roadmap and upcoming phase controls, URL-backed selector, dashboard phase progress, and read-only historical Tree and Journey. Preserved the approved evidence deletion privacy exception. Relevant paths are `src/app/project/[projectId]/{roadmap,tree,journey,dashboard}`, `src/components/project/roadmap`, `src/components/flow`, `src/lib/phases`, navigation, and assistant context.
- `npm test`: 540 tests passed in 47 files. `npx tsc --noEmit`: passed. Ordinary Turbopack build stalled at optimized compilation and was stopped. The Webpack retry failed for Google Fonts DNS (`ENOTFOUND`), including Geist, Geist Mono and Noto Sans JP. Supabase rollback fixture `roadmap_management_check.sql` passed upcoming mutations, replay, and historical delete/write refusal. Local server on port 3000 serves this checkout.
- Authenticated `Package 01 QA` browser walkthrough verified add, edit, keyboard reorder, skip confirmation, persisted viewed phase, and independent active badge. The browser later verified the completed Tree and Journey. Upcoming deletion and historical deletion refusal passed in the rollback fixture.

### CP5 Discovery and initial roadmap

- Applied `20261212000005_roadmap_setup.sql` to Grinote development after explicit approval. The existing wizard RPC stays compatible. The new setup wizard creates the project and first character atomically; explicit roadmap approval creates 1–3 milestones and exactly one root. `roadmap_setup_check.sql` passed all three counts, replay and receipt ownership checks.
- Japanese dream onboarding, count picker, manual fallback, scoped assistant prompt, `get_roadmap`, `read_phase`, and `propose_phases` are implemented. Tree proposals now carry the active phase ID into the drawn preview and save flow.
- Authenticated `Package 02 QA` created a project, answered AI discovery questions, chose three phases, rejected one draft, edited and approved the replacement, generated and saved the active Tree proposal, and completed one generated task for 81 XP. Two upcoming phases remained high-level. The unmodified project-id tool request from the first model response had an incorrect ID; server tools now bind the authenticated project ID per turn.
- Automated coverage combined with CP6: 543 tests in 48 files, TypeScript passed. The manual onboarding fallback was subsequently verified on a one-phase QA project. AI provider error handling passed an isolated test.

### CP6 Review foundation and QA

- User resolved D7: zero action nodes do not automatically become ready; manual review remains available. Applied `20261212000006_phase_review.sql` with approval.
- `phase_review_check.sql` passed readiness, persistent dismissal, reflection, Extend and Advance replay, Consolidate ordering, Redirect, Complete Project, and summary failed-to-ready persistence, all inside rollback. Added review UI, assistant context and approval card, summary generation and retry, and reward/Tree signal integration.
- Browser confirmed one completed generated task, the manual review link with unfinished work, a persisted reflection draft after reload, and the review AI request. Later walkthroughs verified AI Extend approval, manual Advance, Consolidate, Redirect, Complete Project, and historical Tree and Journey. The browser retried a failed summary on an isolated QA phase. CP7 uses the approved lifecycle RPCs.

### CP7 Lifecycle and reset foundation

- Applied `20261212000007_project_lifecycle.sql` to Grinote development after approval. Added lifecycle state changes under the roadmap lock, disabled implicit phase creation via root inserts, and recorded dream edits. The active phase is preserved when resuming a pause; reactivation starts the next upcoming phase when needed.
- `project_lifecycle_check.sql` passed pause refusal with open work, pause/resume replay, blocked task and Tree writes, logged dream edit, completion, archive/reactivation and another-owner rejection. Project Settings and Dashboard now display and control lifecycle status. Pause-aware streak calculation uses Tokyo intervals and preserves existing work and restores.
- Added pure D12 reset scope planning and tests. Phase and full reset writes remain inaccessible. Legacy task XP attribution, evidence cleanup and overflow-transfer interaction still need CP10 verification.

### CP8 Adaptive expansion

- Implemented roadmap count picker, AI expansion/modify proposal modes and explicit approval, active phase activation dialog, final review invitation, and lifecycle-aware roadmap controls. Added ratio and boundary unit tests and the isolated `adaptive_expansion_check.sql` fixture.
- Applied `20261212000008_adaptive_expansion.sql` after explicit approval. `adaptive_expansion_check.sql` passed onboarding suppression, 1/2/3 phase trigger sequences, combined C/B, persisted dismissal, eligible vs. unearned enhancement, boundary invalidation and manual add. The browser showed C at phase 2 and persistent dismissal, B at phase 3, a selectable count of two, AI expansion approval, and disabled manual AI expansion as the ratio fell below two-thirds. Final review A worked below the ratio and its draft was rejected. Reactivation and Redirect also fired the appropriate boundary-based invitations.
- Browser verified Extend through an AI proposal, Advance through manual approval, Consolidate, Redirect, Complete Project, history access, dream edit, Pause/Resume, archive and reactivation. The new active phase accepted a separate detailed Tree. `Package 02 QA` retained one material, one inventory, one completed record and 81 growth XP through the lifecycle checks. Existing `Package 01 QA` retained one material, one inventory, two completed records and 198 growth XP. Five primary QA phases have ready summaries.
- New `Package 02 QA Manual` verified manual one-phase onboarding after closing the AI questionnaire. The browser completed its only action, saw automatic readiness, dismissed it, and confirmed dismissal persisted after reload. An isolated failed-summary state on that QA phase was recovered through the browser retry control and rendered all four structured sections. AI modify also updated an existing upcoming phase through explicit approval. Final verification is recorded below.

### Package 02 exit verification

- `npm test`: 554 passed across 53 files. `npx tsc --noEmit --incremental false`: passed. `git diff --check`: passed. The first final type invocation overlapped a build that regenerated `.next/types`; the sequential rerun passed.
- Eight rollback fixtures passed on the final schema: `roadmap_management_check.sql`, `roadmap_setup_check.sql`, `phase_review_check.sql`, `project_lifecycle_check.sql`, `adaptive_expansion_check.sql`, and the affected foundation regressions `phases_check.sql`, `characters_check.sql`, and `project_settings_guard_check.sql`. Authenticated owner RPCs deny anonymous execution and use fixed search paths. Fixtures covered cross-owner refusal, closed writes, stale versions, and idempotent replay.
- Authenticated browser QA covered AI and manual onboarding, persisted phase selection, roadmap edits, keyboard reorder, skip, AI Tree generation, timer and report in two distinct phases, persisted reflection, readiness and dismissal, all five outcomes, read-only history, summary retry, project lifecycle, and expansion/modify and their approval rules. A provider-error unit test and a simulated failed summary row covered recovery. Upcoming deletion was verified in SQL. A live provider outage and simultaneous browser stress test were outside the observed evidence.
- Final `Package 02 QA` reconciliation: two completed records in two phases, one retained material, one inventory and 163 growth XP (81 plus a later-phase reward of 82 XP). Materials, records and 198 XP in `Package 01 QA` also reconciled after Advance. No historical XP attribution was inferred.
- Ordinary `npm run build` (Turbopack) stalled at optimized compilation. `npm run build -- --webpack` encountered `ENOTFOUND fonts.googleapis.com`. The final retry also returned `EPERM` creating `.next/server/app/project/[projectId]`. Production build remains unverified. App fonts were preserved.
- Main paths: `src/app/project/[projectId]/roadmap` for management and review, `src/components/project/roadmap` and `src/components/assistant` for phase controls and approvals, and the phase-scoped Tree, Journey, Dashboard and task screens. Settings provides lifecycle controls. `src/lib/phases` contains shared roadmap, review, summary and reset-scope logic. `src/lib/rewards/streaks.ts` and `src/lib/inventory/server.ts` implement pause-aware streaks. `src/tools/roadmap.ts` and `src/tools/phase-review.ts` implement phase-aware assistant tools.
- D7 requires at least one action node for automatic readiness. D12 reset scope computes affected phases; reset execution stays disabled. Tokyo pause windows end on the resume day and count actual completions on partial pause days. The Package 01 evidence deletion privacy exception remains available in history.
- Checkout and branch: `E:/FYP Plan/mvp/.claude/worktrees/adaptive-phase-foundation`, `feature/adaptive-phase-foundation`, base `a9c7e9c`. Both packages remain uncommitted. No branch creation, merge, push or deployment. Port 3000 serves this development checkout.
- Package 03 starts at CP9 for Calendar filters and final phase/project statistics. CP10 owns remaining character acquisition, switching, unlocking, overflow transfer, ledger-aware reset and evidence handling. CP11 owns final hardening and production verification. The development feature is ready for Package 03 when authorized.

### Interrupted-session closeout

- Recovered the Package 02 exit state in the existing checkout. The later-phase timer, report confirmation and reward were already complete. Browser evidence showed +82 XP on record 284. The existing database readback confirmed that the record belonged to the later phase and that Package 02 QA had two completed records across two phases, one material, one inventory and 163 growth XP.
- Closed the remaining CP5 test gap. The targeted run of `src/tools/roadmap.test.ts` passed five new tests for one, two and three initial phases, invalid or mismatched counts, and rejection once setup already exists. The follow-up `tsc --noEmit --incremental false` passed. The earlier full 554-test run and eight SQL fixtures were retained as evidence. No production code or schema changed during closeout.
- Closed the remaining CP6 browser gap. Rejecting an AI-generated transition proposal removed the approval controls, and reloading review still showed the same active phase.
- Reviewed the exit gate against the saved evidence. Development checkout verification is complete. The ordinary production build is unverified. Upcoming deletion and concurrency controls were verified through SQL fixtures, and summary failure recovery was verified using an isolated failure fixture. A live provider outage and simultaneous browser requests remain untested.
- Legacy XP attribution and transfer-dependent reset execution remain deferred. Package 03 remains pending. The changes are uncommitted on `feature/adaptive-phase-foundation` at `a9c7e9c`.

### CP9 Calendar, Journey and statistics

- The user approved starting CP9 without a Packages 01–02 checkpoint commit. Continued in the existing feature checkout at `a9c7e9c`. The authenticated dev server on port 3000 rendered the CP9 code from that checkout.
- Calendar resolves URL-backed project and phase selectors from the signed-in user's projects. The server filters worked records by their phase and planned activities by their node's phase. Phase calendars show explicit schedules and recorded work. Project and account-wide views retain project work days and goal dates. Calendar links for historical phases preserve the viewed phase.
- Journey preserves URL-backed phase selection and adds a cumulative view with phase names on records. Phase totals come from that phase's completed records, and completed phases retain their reflection, summary and read-only reports. Project totals are computed once across all completed records, with project streak restores and the inventory time bonus. Long histories load across the API row limit. Task report analysis reads prior completed reports in the task's phase.
- Main paths: `src/app/calendar`, `src/components/calendar`, `src/lib/calendar`, `src/app/project/[projectId]/{journey,task_report}`, `src/components/project/{journey,roadmap/phase-selector.tsx}`, and `src/lib/journey/{history,evidence-db}.ts`.
- Targeted Vitest run: 31 tests across five files passed. Full `npm test`: 562 passed across 54 files, including the five Package 02 closeout tests. `npx tsc --noEmit --incremental false` and `git diff --check` passed. Ordinary `npm run build` stayed in optimized compilation for over five minutes and was stopped. Production output verification is pending.
- Authenticated browser: verified keyboard opening of selectors, project changes, active-phase named schedule rows, historical worked marks, skipped phase with zero marks, reload persistence, and the Journey switch from one active-phase completion to two total completions. Opened the completed-phase report and verified the read-only banner, summary, reflection and stored analysis status. Grinote read-only reconciliation confirmed 1,482 ms and 1,584 ms in separate Package 02 QA phases (3,066 ms total), zero in the skipped phase, and separate totals for the Package 01 and manual QA projects.
- Database changes: none. CP10 next action is the roster UI and existing RPC integration. Reset remains disabled pending legacy reversal and storage-cleanup decisions. CP11 retains the final build, security, model evaluation and acceptance-matrix checks.

### CP10 roster and overflow verification

- Added the Character roster panel, three slots with Lv50 unlock explanations, duplicate catalog selections, switching, separate XP balances and the overflow preview. It uses the existing `character_acquire`, `character_set_active` and `character_transfer_overflow` RPCs and their transaction, concurrency and request replay checks. Feeding binds the character shown to the user to the inventory commit. Main paths: `src/app/project/[projectId]/character`, `src/components/project/character`, the reused onboarding carousel, `src/lib/character/roster-data.ts` and `src/lib/inventory/{actions,data}.ts`.
- Targeted suite: 49 passed across character, inventory and reset-scope tests. TypeScript passed. Existing `characters_check.sql` passed in rollback. A second rollback check verified the browser ledger and fourth-slot rejection.
- Authenticated browser QA used the disposable `Package 03 Character QA` project (`55eebe6f-8edb-4e36-a2d9-e34694517b1c`), seeded via the existing reward RPC. Acquired a duplicate species, transferred 44,750 XP to it while inactive to reach Lv50 and unlock slot three, then acquired and switched to the third character. The first kept 100 overflow and 89,600 lifetime XP. The third alone earned 65 feeding XP and 76 task XP. A running task blocked switching. The roster and XP persisted after reload. Enter opened the transfer dialog and Escape restored focus to its button.
- Read-only Grinote check found 74 positive legacy completions without task ledger entries. Forty-one have reward snapshots with no character identity. No historical events or estimated XP were manufactured. The user approved blocking phase resets that would delete an unattributed XP award and approved preserving lifetime earned XP, received XP, and evolution milestones during verified partial reversal. The user approved transactional queuing and post-commit retry of evidence deletion. No schema changed at this milestone.
- Next action: implement and present the reset migration and rollback fixtures, then apply only after SQL approval. Use the disposable Character QA project for reset browser testing.

### CP10 reset review and CP11 verification preparation

- Prepared `20261212000009_project_reset.sql` and submitted its exact contents for development approval. It has not been applied. `supabase/tests/project_reset_check.sql` is ready for the rollback-only execution. The Settings controls and retry handler are implemented in `settings/reset-actions.ts`, `project-reset-controls.tsx` and `src/lib/journey/evidence-db.ts`. Authenticated browser QA confirmed both reset controls are disabled. Read-only database preflight confirmed all three existing roster RPCs have the expected authenticated grants and fixed search paths, authenticated roles cannot use the private schema, and projects have zero legacy character columns.
- Final pass before reset DB approval: `npm test` returned 562 passing tests across 54 files. TypeScript and tracked whitespace checks passed. Ordinary Turbopack stayed in optimized compile and was stopped. The Webpack diagnosis failed on Google Fonts DNS. A newly generated nested directory in `.next` was writable, so the earlier EPERM was not reproduced by that check. The model evaluation scripts ran but all attempted local API requests failed at loopback with connection errors. The tree eval reported 0/8 model scenarios. No application font or model setting changed.
- Current handoff: wait for explicit approval of migration 09. Run the exact migration and reset fixture in one rollback transaction first. After a successful rollback fixture, apply the approved SQL to `kjlpoyddisxfdpdmweob`, verify the owner contracts and fixtures, enable the controls and run both browser reset flows on disposable data, with synthetic evidence. Re-run final checks before treating the release as complete. Updated `CLAUDE.md`, `docs/phases.md`, `docs/characters.md` and `FINAL_IMPLEMENTATION_REPORT.md`.

### CP10 reset migration application

- User approved applying migration 09 to Grinote development. The first pre-application rollback exposed a PL/pgSQL name collision with `storage.objects.owner_id`. Renamed the function-local variable and separated the fixture's acknowledgement and readback into distinct SQL statements. The next rollback passed both reset paths, ownership, typed confirmation, replay, legacy blocking and queue acknowledgement.
- Applied `20261212000009_project_reset.sql` through the Supabase MCP as `project_reset`, remote version `20261213041825`. Readback verified all four RPCs use SECURITY DEFINER, fixed search paths and authenticated-only public execution. The eight phase, roster, roadmap, lifecycle and Settings rollback regressions plus the new reset fixture passed after application.
- Settings activates its reset controls when the installed evidence queue RPC responds. Authenticated browser QA confirmed typed-name protection and executed both reset modes on `Package 03 Character QA`. Phase reset kept the action Tree, cleared two records and 160 XP, preserved 65 feeding XP and both evolution stamps, and removed the single synthetic evidence file with an empty queue after cleanup. The same task received a new 76 XP award after reset. Full reset then cleared roadmap and reward history, retained the first character at Lv1 with zero balances, preserved the project settings and the QA memo, and returned to initial roadmap setup.
- The next release gate is a successful ordinary production build, reachable local model evaluations and the remaining final end-to-end checks. No simulated storage outage was induced. The existing checkout remains uncommitted.

### CP11 verification handoff

- Recovered upstream §16 into `ACCEPTANCE_CRITERIA.md` and reconciled all 40 scenarios individually. The release report retains prior browser and SQL evidence and identifies the remaining live AI provider-failure gap for AC-36.
- Recovered the interrupted SQL result. The extended reset fixture passed, including cross-owner queue isolation, duplicate acknowledgement and rolled-back deletion. The interrupted shell result sessions had expired. A final rerun passed 563 tests across 55 files, TypeScript and whitespace checks. The new test covered injected purge failure, retry and duplicate safety.
- Concurrent owner requests starting from roadmap version 7 produced one logical dream update. The duplicate pair succeeded, a distinct stale request reported `roadmap_version_conflict`, and readback showed version 8.
- Authenticated post-reset browser smoke verified two-phase setup, manual Advance, expansion deferral, read-only historical Journey and reflection, retained character, stale form recovery, successful expansion, pause and resume. With explicit approval, typed-name validation and project deletion passed on Package 03 Character QA. The dashboard confirmed deletion, and the database reported zero linked phase, material and character rows.
- Ordinary production build and live local model evaluations remain environmentally blocked. The final report records exact commands, expected outputs, and production steps. The checkout remains uncommitted. The recommended checkpoint is `feat: finalize adaptive phase progression and character roster`, subject to approval.

### CP11 local model evidence

- User-provided Windows output confirms real Ollama inference. Journey passed 9/9 on GPT-OSS, 7/9 on Qwen and 8/9 on Gemma. The original Tree fixture returned 3/8, 2/8 and 2/8 respectively.
- The Tree mock returned graph nodes and edges without the active phase ID required by the real tool. Updated only the evaluation fixture. The focused `npm run eval:tree -- -t 'fixture supports active-phase Tree proposals'` check passed without contacting a model. The corrected full Tree run still needs evidence. The attached output contains no ordinary production build result.

### CP11 local verification closeout

- Corrected Tree evaluation completed on Windows. GPT-OSS 20B passed 8/8, Qwen 3.5 9B passed 4/8, and Gemma 4 12B passed 8/8. The five Vitest cases passed, including the deterministic fixture check. The eight-scenario model totals remain the quality measure.
- The user confirmed the ordinary production build succeeded. The feature checkout contained a fresh `.next/BUILD_ID` at 16:57 JST. No production deployment was performed.
- The ordinary build and local evaluation gates are closed. AC-36 still lacks a complete live AI provider-outage walkthrough. Qwen's measured misses are documented. The recommended local checkpoint remains `feat: finalize adaptive phase progression and character roster`, pending approval.
