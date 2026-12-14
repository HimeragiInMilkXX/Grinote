# Project characters

`project_characters` stores independent character identities and balances. Each project starts with one character. One row per project is active. Growth XP stops at the Lv50 cap captured on acquisition. The Rive appearance reaches its final stage at Lv45. Only the first attainment of Lv50 stamps `evolved_at` and unlocks one additional slot. There are at most three slots. The catalog permits repeated species, with independent names and growth. Full reset or project deletion are the supported removal paths.

| Balance | Meaning |
| --- | --- |
| Growth XP | XP that determines the current level, capped at the acquisition threshold |
| Lifetime earned XP | All XP awarded directly to that character from tasks and feeding |
| Received XP | Cumulative XP transferred in from another owned character |
| Overflow XP | Spendable direct awards above the Lv50 growth cap |

## Awards and switching

`complete_task_with_reward` and `commit_inventory` write awards and snapshots transactionally and guard against retries. The active character's version binds the award or feeding transaction to that character. The active character's preferences apply to feeding and loot. D13 uses the highest growth stage in the project as the reward character factor. Historical breakdowns render the award as recorded, including older records without character-ledger attribution.

`character_acquire` enforces the unlock count and acquires an inactive character. `character_set_active` locks the project and refuses a switch during active, paused or reviewing work. A version check covers both participating rows. Settings manages the active character's name. Inventory stays project-wide across switches and phase changes.

## Overflow transfer

`character_transfer_overflow` validates both owners through the project and checks both versions. The confirmed amount is the minimum of the requested XP, donor balance and recipient growth room. Transfers are 1:1 and can target an inactive character. The donor keeps excess and lifetime earned XP. The recipient adds to growth and received XP. A transfer that reaches Lv50 records the first milestone. Both ledger entries and the replay receipt commit together. A repeated request returns its original result.

The Character page reuses the onboarding carousel and live inventory view. Feeding checks that the character shown at confirmation is still active before consuming the food. A conflicting tab refreshes the roster before the user retries.

## Maintenance and reset

The character foundations and cutover migrations are `20261212000003_character_roster.sql` and `20261212000004_roster_cutover.sql`. Test `supabase/tests/characters_check.sql` against the authorized development database in a rollback transaction. For browser QA at Lv50, seed only a disposable project through the existing trusted reward contract.

The reset migration reverses verified task XP from overflow before growth, keeps previously received XP, lifetime earned XP and milestone stamps, and preserves XP from feeding. It refuses phase reset over positive rewards without a matching ledger entry. A full reset clears the first character's balances and stamps and removes later characters. Refer to the implementation handoff for deployment status.
