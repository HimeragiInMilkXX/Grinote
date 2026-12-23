/**
 * Numbers of the selected project on /dashboard (Figma `Layout / SelectedProjectSummary`). Pure and unit-tested;
 * the queries are in `list-stats.ts`.
 */

import { phaseReadiness } from "@/lib/phases/readiness-rules";

export type TodayStatus = "pending" | "done" | "none";

export type ProjectListStats = {
    /** completed tasks of the current phase ÷ all its tasks, 0–100 (null: the project has no tasks yet) */
    progress: number | null;
    /** tasks the user has worked on (abandoned attempts don't count) */
    tasksWorked: number;
    /** pending: an unfinished schedule entry for today or earlier · done: today's entries are finished · none: nothing scheduled */
    today: TodayStatus;
    streak: number;
    /** progress inside the current level, 0–1 */
    xp: number;
};

export type ProgressNode = Parameters<typeof phaseReadiness>[0][number] & { phase_id: string | null };

/** Whole percent of finished tasks. Only the active phase counts; without one (a finished project) every task does. */
export function progressPercent( nodes: readonly ProgressNode[], activePhaseId: string | null ): number | null {

    const { done, total } = phaseReadiness( activePhaseId ? nodes.filter( n => n.phase_id === activePhaseId ) : nodes );
    return total === 0 ? null : Math.round( done / total * 100 );

}

/** Distinct tasks with a record, plus each 単発タスク (no node) once. */
export function countWorkedTasks( records: readonly { node_id: string | null }[] ): number {

    const nodes = new Set<string>();
    let spontaneous = 0;

    for( const r of records ) {

        if( r.node_id ) nodes.add( r.node_id );
        else spontaneous++;

    }

    return nodes.size + spontaneous;

}

export function todayStatus( items: readonly { scheduled_for: string; done_at: string | null }[], todayKey: string ): TodayStatus {

    if( items.some( i => !i.done_at && i.scheduled_for <= todayKey ) ) return "pending";
    if( items.some( i => i.done_at && i.scheduled_for === todayKey ) ) return "done";
    return "none";

}
