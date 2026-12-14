# Package 03 — Analytics integration, multiple characters and production hardening

**Original checkpoints:** CP9–11 plus outstanding D12 reset/transfer integration. **Suggested model:** GPT-6.2 Medium for routine work, High for overflow/ledger/reset and security review. **Dependencies:** verified Packages 01 and 02. **Outcome:** all approved phase and multiple-character functionality is implemented, persisted and verified in the development environment; final release readiness is documented. Deployment itself requires approval.

Read `00_EXECUTION_GUIDE.md`, `IMPLEMENTATION_PROGRESS.md`, and the actual gate evidence from Packages 01–02. Master reference: §A4–A10, §B, §C2–C9, D4–D8/D12–D14, §E, §F CP9–11, §G–H. Inspect only relevant actual changes. Do not replan the upgrade or undo approved implementation merely because a different model is now executing.

## CP9 — Calendar, Journey, Reports and Analysis

- `/calendar` remains cross-project. Extend `getCalendarData`, `src/lib/calendar/week.ts`, `day-panel.ts` and existing calendar UI with project and phase filters. Worked days/records and schedule entries follow selected phase and project. Preserve project-wide calendar view and correct time/record semantics; schedule items inherit phase via node. Do not reset project-wide streak or focus totals when phases switch.
- `/project/[id]/journey`: `loadJourneyEntries` and `computeJourneyStats` support phase and project-wide view. Label selected phase and expose scope toggle, preserve historical entries, reports, per-task AI analysis, summary/reflection on closed phase. `?phase=` and phase selector remain viewing controls, not activation. Ensure data aggregation does not double count and respects permissions; use meaningful phase statistics and cumulative history rather than arbitrary ambition percent.
- Audit A5 says there is no separate Reports/Analysis page: integrate their existing task report/analysis and Journey presentation, not invent new pages. Preserve existing report/analysis pipeline and AI contexts. Finish Dashboard phase/aggregate integration where needed. Ensure schedule and mini-tools still use active-phase scope, Materials stay project-wide, no unintended disappearance of historical activity.

**CP9 checks:** test cross-project and phase filtering, project totals equal legitimate phase contributions, date/worked-day and schedule behavior, historical read-only scope, task report analysis and summary display, pause-aware streak and persistence. Target pure calendar/journey tests and run full common checks. Browser verify selection, toggle, reload and historical access; record evidence.

## CP10 — Additional characters, overflow and reset completion

### 1. Finish roster UI and acquisition

- Use the existing character page, `CharacterPickCarousel`, name field, `RiveCharacter` and `CharacterXPBar`. Add three slots, locked slot condition, active badge and 「アクティブにする」, 「新しい仲間を迎える」. Reuse existing list; same character type can be selected again. Each character has independent ID, name and growth state. No individual deletion (D6); only approved full reset/project deletion removes characters. No breeding, new assets, new collectible systems or external rewards.
- D4/D8: level capped at 50, final appearance at 45; `evolved_at` first reached at cap and stays through partial reset. Slots allowed = min(3, 1 + count of evolved characters). Switching to a previously evolved character does not create another unlock. Acquiring a duplicate species is valid; fourth slot rejected. Complete/verify `character_acquire` and `character_set_active` server actions and RPCs with one active character, valid ownership, locking and version/idempotency. Respect approved open-task switching restriction; avoid misattributed rewards. Inactive characters get no automatic task/feeding XP.

### 2. Complete lifetime and overflow accounting

- Display 成長XP / 累計XP / 余剰XP. Earned XP allocation from Package 01 must remain capped growth + spendable overflow + cumulative earned lifetime. Feeding uses active character preferences; inventory is project-wide. Highest growth stage among project characters determines `characterFactor` (D13). Old reward breakdown remains readable.
- Add 「余剰XPを渡す」 dialog: choose eligible uncapped character in same project, amount, preview recipient level change. D5 transfer is 1:1, not required that recipient is active; amount limited to recipient room, remainder stays with donor. No new currency or exchange rate. Donor lifetime XP does not decrease on transfers; keep `received_xp` distinct. Transfer reaching cap stamps `evolved_at` once. Use `character_transfer_overflow` and atomic ledger `transfer_out`/`transfer_in`, version/ownership checks, idempotency, no double-spending or negative balance. Ledger correlation must support both sides without duplicate request-key failure; use the approved DB contract or report any required narrow correction.
- Ensure cap computed from catalog curve at acquisition, no unbounded visible level. Test exact boundaries, recipients with insufficient room, stale UI versions, duplicate requests, unauthorized donors/recipients, no room, duplicate species, max slots and rollback. Reconcile growth, lifetime, received and spendable balances according to D5/C7, not arbitrary sum across these distinct metrics.

### 3. Complete D12 reset and ledger integration

- Read CP7 handoff and D12 verbatim. Finish any deferred `project_reset` paths, storage cleanup and UI. Both reset modes strongly confirmed (typed project name), refused while task open. Phase N reset: retain N tree but clear progress; clear specified data for N and later affected phases, preserve later high-level roadmap and skipped/order, preserve project Materials/settings, revert task XP/loot according to D12, recompute level/streak/boundary; keep characters/evolution stamps, already-transferred XP and consumed-loot feeding XP as documented. Full reset: clear all specified phase/history/reward/inventory/mailbox/evidence state, keep first character at Lv1 with stamps cleared and remove extras, return to roadmap setup. No other ordinary reopening/deletion of closed phases.
- Verify backfilled legacy record attribution before exposing reset, and resolve any remaining lifetime-XP reset semantics or irreversible storage-cleanup risk through a targeted approval (see common safety checks). Do not silently fake ledger events, delete real evidence as a test, or add a more punitive rollback rule. Ensure authorization and guard bypass only for explicitly authorized reset/project deletion; never permit unrestricted historical writes. Confirm that post-reset rewards can be earned once and do not resurrect stale proposal/version state.
- Implement/finish preview of affected phases, records and XP in Settings danger zone, both reset actions and user-visible confirmation. Enable only verified paths. If blocked, report exactly which acceptance criterion remains unmet; do not claim production-ready.

**CP10 checks:** `roster.test.ts`, `reset.test.ts`, SQL `characters_check.sql` and `phases_check.sql` (rollback-only), active uniqueness, fourth character error, duplicate overflow redemption refusal, donor/recipient caps, exact reset reversal under approved limits, retained evolution stamp, full reset first-character behavior, status/ownership/authorization. Verify browser task + feed + acquire + switch + transfer + reset on authorized disposable test data, including reload and error feedback. Use existing catalog/test fixtures rather than creating arbitrary new mechanics. Run common full checks.

## CP11 — Full regression, hardening and release evidence

### Automated and database verification

- Run full `npm test`, `npx tsc --noEmit`, `npm run build` and relevant existing local model evals. Preserve existing evals and add focused tool/eval coverage as needed for roadmap, transitions and expansion, especially smaller configured models. Do not add Playwright infrastructure if the approved plan retains built-in browser manual E2E. Run all source §G rollback-only SQL checks through authorized Supabase MCP. Include true concurrent version/duplicate-request protections and independent authorization checks (not just a UI denial).
- Verify RLS and security-definer grants/search path/auth checks, cross-project and cross-phase FK/ownership consistency, protected historical rows and direct-write attempts, reward/feeding/overflow idempotency, lifecycle gates, delete/reset cascades, storage cleanup/retry behavior, no unapproved AI mutations, valid persistence across reload. Check failure rollback and conflict errors. Verify no legacy `projects.character_*` dependencies remain after approved migration cleanup.
- Confirm migration ordering and applied status, generated types, no accidental production changes, no credentials or sensitive user data in source/logs/evidence. Retest after fixes. Do not add unrelated architecture or refactoring.

### Browser walkthrough (real dev server)

Start/reuse existing dev server and use built-in browser/test account. Use authorized disposable test data only for destructive scenarios. Record screenshots and evidence for the full journey and actual behavior; group related checks to avoid redundant tool calls, without skipping acceptance tests.

| Scenario | Acceptance evidence |
|---|---|
| Create project, enter 夢, AI discovery/count 1–3, edit/reject/approve roadmap, first phase tree | AC-01–05, 35 |
| Task start/timer/report/reward, automatic and manual review, all five outcomes, summary and historical read-only | AC-06–14 |
| Materials/character persist; viewed phase distinct; calendar/report/analysis scope | AC-15–18 |
| Expansion C/B/A and merged short-roadmap cases, dismiss/retry, boundary replacement, 2/3 gating and manual add distinction | AC-19–24 |
| Character unlock at Lv50, duplicate species, select active, independent growth, cap/lifetime/overflow transfer, max 3 | AC-25–31 |
| Pause/resume streak, complete/archive/reactivate, new phases after reactivation | AC-32–34 |
| AI failure (temporary bad `AI_BASE_URL`/missing key with approved test configuration, then restore), reject, retry, persistence | AC-35–36, 39 |
| Duplicate phase/reward/transfer requests and cross-user access rejected | AC-37–38 plus ledger checks |
| Both D12 reset modes and D14 edit ambition; protected historical data otherwise | Additional approved decisions |
| Existing timer, task report, rewards, spontaneous 単発, mini-tools, schedule tick, materials, feeding, settings, goal notices | AC-40 |

Record pass/fail/not verified for each AC-01–40, plus D1–D14 coverage and any untested branch. Do not mark an AC passed solely because the code exists. Browser checks complement SQL/unit tests; they do not substitute for server authorization checks.

### UI accessibility and documentation

- Existing Japanese UI conventions; status text alongside icons, keyboard/focus access, contrast, dialog focus trap/Esc, `aria-live` transitions, no drag-only controls. Test with actual browser; retain existing reduced-motion support if present. Fix only relevant regressions. No Figma changes.
- Update `CLAUDE.md`, `docs/phases.md`, `docs/characters.md` and progress. Explain schema/RPC contracts, phase lifecycle, D1/D2 expansion, XP semantics, reset limits, DB setup/migrations, known in-memory assistant limitation and project-level target-date behavior. Keep useful technical details and exact commands, not verbose narrative.

## Final exit gate and report

A complete verified journey is required: create project → 夢/discovery → roadmap approval → first Tree → task/Journey/character → reflect/transition → history preserved → next phase → expand → earn/switch/transfer/acquire characters → pause or complete/reactivate. Data must persist and no mock behavior may be passed off as implementation.

Deliver a final implementation report (in repo, e.g. `docs/phase-upgrade/FINAL_IMPLEMENTATION_REPORT.md`) with:

1. Completed scope and any deviations from the approved master.
2. Changed files, data model, RPCs and migrations with approval/applied status.
3. Actual test commands/results, SQL results, browser screenshot references and AC-01–40 matrix with D1–D14 checks.
4. Known limitations, blocked or failed items, risk and remediation; do not label unverified work complete.
5. Environment/setup/deployment instructions, production smoke-test steps and outstanding release approvals. Dev success does not establish deployed production success.
6. Final progress record and suggested commit; commit/push/deploy only with Oscar's authorization.

Stop at the verified final gate. If any critical acceptance criterion, security/data-integrity condition or reset path remains blocked, report the blocker and the smallest next action instead of declaring the upgrade finished.

## Launch prompt

> Execute Package 03 using `docs/phase-upgrade/03_FINALIZATION.md`, `00_EXECUTION_GUIDE.md`, `IMPLEMENTATION_PROGRESS.md` and referenced sections of `MASTER_IMPLEMENTATION_PLAN.md`. Verify actual completion of Packages 01 and 02 without repeating the audit. Implement CP9–11 directly, including outstanding D12 reset/transfer integration, multiple characters, overflow and full regression. Use Supabase MCP only against the authorized dev DB and obtain approval for each migration before applying it. Start/reuse the dev server and conduct the real browser walkthrough with evidence. Follow the approved master, ask only about material blockers or pending approvals, update progress and deliver the final verification report. Do not push or deploy without my approval.
