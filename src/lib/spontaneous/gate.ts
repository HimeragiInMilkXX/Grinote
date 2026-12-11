/**
 * When may the user start a 単発タスク? Only after today's scheduled tasks are done (no pending
 * entry on today's schedule; no entries at all counts as done) and while no record is open
 * (active / paused / waiting for its report).
 */

export interface SpontaneousGateInput {
    /** pending entries on today's schedule */
    todayPending: number;
    /** an active, paused or reviewing record exists */
    hasOpenRecord: boolean;
}

export type SpontaneousBlock = "pending_schedule" | "open_record";

/** Why it can't start (null = it can). An open record is reported first. */
export function spontaneousBlock( input: SpontaneousGateInput ): SpontaneousBlock | null {

    if( input.hasOpenRecord ) return "open_record";
    if( input.todayPending > 0 ) return "pending_schedule";

    return null;

}

export const canStartSpontaneous = ( input: SpontaneousGateInput ): boolean => spontaneousBlock( input ) === null;
