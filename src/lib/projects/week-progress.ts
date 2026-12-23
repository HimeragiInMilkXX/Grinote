/**
 * Numbers of the week list on the project dashboard (Figma `List / DaysOfWeek`: 「1タスク・全体10%」). Pure and unit-tested;
 * the queries are in `src/app/project/[projectId]/(ready)/dashboard/serverActions.ts`.
 */

export type WeekPhaseNode = { id: string; isLoop: boolean | null; repetitions_required: number | null };

/** A completed record: `day` is its Tokyo day key (`completed_at`, or `updated_at` for records before the reward engine). */
export type WeekCompletion = { node_id: string | null; day: string };

export type WeekDayProgress = {
    dayKey: string;
    /** completed records of that day (単発タスク count too) */
    tasks: number;
    /** completions of the active phase up to the end of that day ÷ completions the phase needs, 0–100 (null: no tasks yet) */
    overall: number | null;
};

/** How many completions a node needs: 1, or its repetitions when it repeats. */
export const requiredCompletions = ( node: WeekPhaseNode ): number => node.isLoop ? Math.max( 1, Number( node.repetitions_required ) || 1 ) : 1;

export function buildWeekProgress( dayKeys: readonly string[], phaseNodes: readonly WeekPhaseNode[], completions: readonly WeekCompletion[] ): WeekDayProgress[] {

    const required = new Map( phaseNodes.map( n => [ n.id, requiredCompletions( n ) ] ) );
    const total = [ ...required.values() ].reduce( ( sum, n ) => sum + n, 0 );

    return dayKeys.map( dayKey => {

        const upToDay = new Map<string, number>();
        let tasks = 0;

        for( const c of completions ) {

            if( c.day === dayKey ) tasks++;
            if( c.node_id && c.day <= dayKey && required.has( c.node_id ) ) upToDay.set( c.node_id, ( upToDay.get( c.node_id ) ?? 0 ) + 1 );

        }

        // a node can't count more than it needs
        const done = [ ...upToDay ].reduce( ( sum, [ id, n ] ) => sum + Math.min( n, required.get( id ) ?? 0 ), 0 );

        return { dayKey, tasks, overall: total === 0 ? null : Math.round( done / total * 100 ) };

    } );

}

/** What the centre text of a row says: tasks done, with the cumulative percent when the phase has tasks. */
export function weekRowText( day: Pick<WeekDayProgress, "tasks" | "overall"> ): string {

    return day.overall === null ? `${day.tasks}タスク` : `${day.tasks}タスク・全体${day.overall}%`;

}

/**
 * Share of the phase's completions that are done, 0–100 (null when the phase has no tasks). `completedNodeIds` has one entry
 * per completed record; a node can't count more than it needs (same rule as `buildWeekProgress`).
 */
export function completionPercent( phaseNodes: readonly WeekPhaseNode[], completedNodeIds: readonly ( string | null )[] ): number | null {

    const required = new Map( phaseNodes.map( n => [ n.id, requiredCompletions( n ) ] ) );
    const total = [ ...required.values() ].reduce( ( sum, n ) => sum + n, 0 );
    if( total === 0 ) return null;

    const counts = new Map<string, number>();
    for( const id of completedNodeIds ) if( id && required.has( id ) ) counts.set( id, ( counts.get( id ) ?? 0 ) + 1 );

    const done = [ ...counts ].reduce( ( sum, [ id, n ] ) => sum + Math.min( n, required.get( id ) ?? 0 ), 0 );

    return Math.round( done / total * 100 );

}
