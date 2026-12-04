import { atom } from "jotai";

/** Bumped after any inventory change (feeding, claims, task completion) so the navbar dot and badges reload. */
export const inventoryVersionAtom = atom( 0 );

/**
 * task_complete: true while the reward choices of the task are waiting to be shown or open, so
 * the next-action popup waits until they're closed (two popups never stack).
 */
export const rewardChoicesPendingAtom = atom( false );
