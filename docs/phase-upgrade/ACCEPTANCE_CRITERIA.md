# Acceptance criteria

Upstream product specification §16, supplied for CP11.

| ID | Test scenario | Expected result |
|---|---|---|
| AC-01 | Create a project with an Ambition | Updated onboarding works correctly |
| AC-02 | Select an initial phase count | User can select between one and three phases |
| AC-03 | Generate initial phases | AI proposes relevant, editable phases |
| AC-04 | Approve initial roadmap | Approved phases are persisted |
| AC-05 | Activate the first phase | Only the active phase receives a detailed working Tree |
| AC-06 | Complete a task | Existing task and reward mechanics continue working |
| AC-07 | Complete required phase tasks | Phase review becomes available automatically |
| AC-08 | Request manual review | User can initiate review before completing all required tasks |
| AC-09 | Advance to the next phase | Previous phase closes and the next phase becomes active |
| AC-10 | Extend the current phase | Current phase remains active with approved changes |
| AC-11 | Insert a consolidation phase | New intermediate phase is inserted without losing historical records |
| AC-12 | Redirect upcoming phases | Roadmap changes only after explicit approval |
| AC-13 | View a completed phase | Historical Tree, Journey, Reports, Analysis, and reflection are accessible |
| AC-14 | Attempt to modify a completed phase | Modification is rejected |
| AC-15 | Transition between phases | Materials and characters remain intact |
| AC-16 | Switch the viewed phase | Correct phase information is displayed without changing the active phase |
| AC-17 | View Calendar | Project-wide history and phase filtering work |
| AC-18 | View Reports and Analysis | Project and phase statistics remain consistent |
| AC-19 | Reach expansion trigger C | Appropriate invitation appears |
| AC-20 | Ignore invitation C | Fallback invitation B appears at the appropriate boundary |
| AC-21 | Ignore invitation B | Fallback invitation A appears during the final phase review |
| AC-22 | Successfully expand roadmap | Obsolete fallback invitations are suppressed |
| AC-23 | Request manual expansion below two-thirds completion | Request is unavailable |
| AC-24 | Request manual expansion at or above two-thirds completion | Request is available |
| AC-25 | Reach final character evolution | Additional character creation becomes available |
| AC-26 | Acquire another character | New character has independent growth data |
| AC-27 | Select an existing character species again | Duplicate character species are supported |
| AC-28 | Switch active characters | Subsequent XP is assigned to the correct character |
| AC-29 | Earn XP with a fully evolved character | Lifetime XP and overflow follow the approved accounting model |
| AC-30 | Redistribute overflow XP | Correct recipient receives XP without duplicate redemption |
| AC-31 | Attempt to acquire a fourth character | Creation is prevented |
| AC-32 | Pause and resume a project | Progress is preserved |
| AC-33 | Complete a project | All historical data remains accessible |
| AC-34 | Reactivate a completed project | Additional phases can be established without losing history |
| AC-35 | Reject an AI proposal | No proposed changes are applied |
| AC-36 | Simulate AI failure | Existing data remains intact and recovery is possible |
| AC-37 | Submit duplicate transition requests | Duplicate state changes are prevented |
| AC-38 | Access another user's project or phase | Unauthorized access is rejected |
| AC-39 | Reload the application | Persisted phase and character states are restored correctly |
| AC-40 | Run regression tests | Existing functionality unrelated to this upgrade remains operational |

Interpret terminology according to subsequent approved decisions:

- Ambition is displayed as 夢.
- Character unlocking occurs at Lv50, not Lv45.
- Reports and Analysis refer to the existing Journey, task report and analysis functionality, not separate newly invented pages.
- Historical immutability includes the approved reset and evidence deletion exceptions.
- Manual expansion follows D1–D3.
- Automatic phase readiness follows the updated D7.
- All subsequent approved reset and XP accounting decisions remain applicable.

Do not revert these decisions to the earlier conceptual specification.
