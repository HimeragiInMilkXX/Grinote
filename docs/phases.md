# Adaptive project phases

The project owns the 夢, settings, materials, character roster, inventory and cumulative effort. Each `project_phases` row owns its Tree, records, task journals, review and summary. Schedule items and material pins inherit phase membership from their nodes. Mini-tool data follows the work record. The active phase is the only ordinary write target for tasks and Trees. The URL's `phase` query selects a view and never activates it.

## Lifecycle

- Onboarding creates the project and first character. The roadmap setup accepts one to three phases through the manual form or an explicitly approved AI proposal. It activates the first phase and creates its root. Remaining phases are high-level plans.
- The roadmap orders completed, active, upcoming and skipped phases. Upcoming phases can be edited, reordered, skipped or removed. Historical Trees and Journeys are read-only. The owner can delete evidence from their own confirmed report through the privacy exception.
- Automatic readiness requires at least one action node and all action nodes complete. A user can always open review manually. Reflection is saved before the review. Extend keeps the active phase. Advance, Consolidate and Redirect close it and activate a successor. Complete Project closes it and ends the project. A summary run can fail and be retried without reopening the phase.
- The project lifecycle is active, paused, completed or archived. Pause blocks work and excludes missed days within the pause window from the project streak. Resume keeps the active phase. Reactivation can start the next planned phase. Editing the 夢 records the change without rewriting earlier phases.

## AI proposals and expansion

The assistant's discovery, phase editing, Tree changes and review tools prepare proposals. The approval action sends an owned project ID, the selected phase or current boundary where applicable, a roadmap version and a request ID. The database checks the current state and ownership again when it applies a write. Rejecting or losing an in-memory proposal leaves saved state unchanged.

- C is evaluated when a phase activates and fewer than two upcoming phases remain. B is evaluated when none remain. The same activation can combine C and B. Initial setup suppresses these prompts. A is offered in final-phase review when no successor remains.
- An invitation is shown at most once per level for the current boundary. Dismissal persists. A successful expansion recomputes the boundary. Manual AI expansion requires at least two-thirds of non-skipped phases to be complete. Manual phase creation is available independently.

## Calendar and Journey

Calendar is cross-project by default. A selected project exposes the phase selector. Phase scope shows the phase's actual work and explicit task schedules. Work days, target-date markers and all-phase views remain project features. Worked-day markers use Tokyo start and finish dates.

Journey offers the selected phase and the cumulative project. Historical phase statistics use its closure date. The project view includes each completed record once and includes project streak restores and the inventory time bonus. Reports and AI analysis stay on their original record and phase. New task analysis reads previous reports in that phase. The project does not calculate a percentage against its 夢.

## Database contracts

`20261212000001_phase_foundation.sql` through `20261212000008_adaptive_expansion.sql` form the verified development baseline. Read the migration and fixture log in the implementation handoff before applying anything to another environment. Phase and project guards use owner constraints, fixed search paths, roadmap versions and request receipts. The single-active-phase index independently limits active phases.

## Reset

`project_reset_preview` and `project_reset` are defined in `20261212000009_project_reset.sql`, applied and verified on Grinote development. Both modes compare the typed project name and refuse to run while a task is active, paused or awaiting its report.

- Phase reset keeps the selected Tree and clears its progress, records, schedules and review. Previously started phases after it return to upcoming at the same position with their roadmap details and root. Skipped phases are preserved. Materials and project settings stay. The reset reverses attributable task XP and held loot, keeps transfer recipients and feeding awards, and blocks when the scope includes an unattributed positive legacy reward.
- Full reset deletes the roadmap, work history, inventory and mailbox and returns to roadmap setup. It keeps project settings, materials and the first character's identity at Lv1. It clears XP, evolution state and extra characters.
- The reset transaction records old private evidence folders in a per-owner queue. The app uses the Storage API after commit and acknowledges a folder only after the database sees it empty. Settings provides a retry for pending cleanup. Disposable browser QA verified cleanup of a synthetic evidence file.
