# Grinote — Three-package execution guide

Source: Opus's supplied implementation plan, decisions D1–D14 (2026-12-12). This is an execution split, not a new architecture or a repository audit. The verbatim source is `MASTER_IMPLEMENTATION_PLAN.md`; its [V], [A] and [R] labels remain meaningful. The application is in production finalization, but the migration target is the explicitly approved development database only.

## Execution order

| Package | Original checkpoints | Recommended effort | Exit milestone |
|---|---|---|---|
| 01 — Foundation | CP1–3 | High for DB/RPC and cutover; Medium for routine call-site updates | Existing projects backfilled; phase-aware working app and roster-backed rewards |
| 02 — Adaptive progression | CP4–8 | Medium for UI; High for transitions, lifecycle/reset | Complete working phase lifecycle, onboarding, review, expansion and history |
| 03 — Finalization | CP9–11 | Medium for integration; High for XP transfers, reset and security | Complete product scope and verified end-to-end journey |

The original plan places reset work across CP7 and CP10. Package 02 establishes the lifecycle/reset implementation and tests what is safe with the available ledger; Package 03 completes and verifies the reset/transfer interaction. Do not expose a partially implemented reset to users. The original checkpoint boundaries and decisions otherwise remain intact. No package is guaranteed to fit a particular usage allowance.

## Start instructions

Copy this folder into the repository (for example `docs/phase-upgrade/`). Keep the master plan and progress document there. Start a new coding-agent session for each package or after a verified checkpoint if needed. Read the corresponding package, the common rules below and the progress record. Open only the master sections referenced by the current checkpoint when more detail is required. Do not repeat the original broad audit or generate a new plan.

The source says that plan approval is pending and lists several [R] items requiring confirmation. Approve the plan and the [R] items you accept before instructing implementation; resolve any remaining decisions only where they block execution. The split itself does not approve SQL, destructive actions, commits or deployment. Use the launch prompts at the end of each package; substitute the actual repo path if different.

## Common rules for all agents

- Follow the master plan and D1–D14. Do not substitute the older product prompt where the audited plan has a newer decision (especially D9, D10, D12, D13, D14). Do not add features or redesign unrelated screens. Use existing Japanese UI conventions, English technical documentation and code comments. No Figma work.
- Work on a feature branch, never directly on `main`. Inspect working-tree status and preserve existing uncommitted changes. Do not commit without Oscar's approval (source §H); prepare the checkpoint and report the exact suggested commit instead if approval is absent.
- Perform a focused preflight against actual files, schema and prior checkpoint evidence. Do not assume prior work succeeded. If a discrepancy blocks execution, report the concrete issue, evidence and smallest necessary decision. Do not use a discrepancy as an excuse to replan everything.
- Supabase MCP: verify target is the authorized Grinote development DB before any operation; use narrowly scoped schema queries, not full repeated audits. Present each migration SQL for review and obtain explicit approval before applying it, as required in the source §H. Preserve existing projects/accounts and their data (D10); no DB wipe. Run SQL verification in rollback-only scripts and avoid mutating unrelated records. Never expose credentials or user data in reports.
- Use existing per-route `serverActions.ts`, pure `src/lib/**` modules, Jotai, proposal-card patterns, and existing test infrastructure. Validate user/project/phase ownership and state server-side and in the database; do not rely on client UI gates. AI proposals require explicit user approval. Preserve working data on AI failure.
- Work on one checkpoint at a time. At every checkpoint run the source's verification requirements: `npm test`, `npx tsc --noEmit`, `npm run build`; targeted tests during implementation; relevant Supabase SQL tests via MCP after authorized migrations. Inspect actionable failures rather than dumping huge output. Start/reuse the dev server for real browser tests; do not repeatedly restart or capture redundant screenshots. Record test commands, actual outcomes and evidence, not just assertions.
- After each checkpoint update `IMPLEMENTATION_PROGRESS.md`. Stop at a verified boundary if usage is low. If interrupted mid-checkpoint, explicitly record it as incomplete, including migration state and safe restart steps. Do not call work complete unless verified. Keep deferred items visible. Never deploy or push without authorization.
- Preserve the source's known limitations unless a security/integrity defect prevents safe implementation: chat remains in memory, no new Playwright infrastructure, project target date remains required, phase reset has the specified limits on already-transferred XP and consumed loot. Report these in the final handoff.

## Focused safety checks (not new product decisions)

These are execution risks identified while splitting the supplied plan. Verify them at the indicated checkpoint and escalate only concrete unresolved blockers:

| When | Check |
|---|---|
| CP1–3 | Schema and application cutover must be coordinated. Do not remove legacy `projects.character_*` columns or enforce new write contracts while the running application still requires them. Stage migration(s) or use a coordinated dev cutover, with approval, and verify the complete flow before the package is considered stable. |
| CP1 | The source's three-character `CHECK` is implemented as a slot-range constraint (1–3) plus unique `(project_id, slot)` and transactional acquisition enforcement; an ordinary PostgreSQL CHECK cannot count other rows. Ensure all child phase/project/user references agree and parent nodes cannot cross phases. Secure definer RPCs, grants, locks and idempotency keys must prevent cross-user access and unintended concurrent writes. |
| CP1 / CP7 | Backfilled historical records predate the new XP ledger. Determine from actual reward snapshots what can be attributed exactly before promising D12 rollback; never manufacture historical events or XP. If exact legacy reversal is impossible, ask Oscar for a policy before enabling the affected reset path. |
| CP6 | D7 says all action nodes done; an empty tree's automatic-review behavior is not explicitly decided in D7. Check existing intent/tests; if unresolved, confirm only this edge case rather than inventing a behavior. |
| CP7 / CP10 | The source proposes evidence deletion before the DB reset. That risks irreversible loss if the DB operation fails. Verify the safest feasible ordering/retry mechanism; obtain approval for any departure from the source. Also confirm how lifetime XP is treated on reset if D5 and D12 are insufficient to resolve it. |
| CP7 / CP8 | D1 has explicit outcomes for 1/2/3 phases; use those rather than the older generic trigger descriptions. D12 is the explicit exception to historical read-only rules; normal UI, API and direct writes must not bypass it. |

## Source authority

The master includes the detailed schema and RPC contract, UI plan, D1–D14, reset rules, verification plan and risks. Some technical details remain [R] until approved. If the source and these execution packages differ in product behavior, follow the approved master decision and record the discrepancy. The package split and safety gates are operational recommendations; no live repository or database was independently inspected when preparing them.
