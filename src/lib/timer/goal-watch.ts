"use server";

import { createClient } from "@/utils/supabase/server";
import { intervalToMinutes } from "@/lib/rewards/breakdown";
import { loadTodayFocusMs, scheduleTodayKey } from "@/lib/schedule/data";
import { asTimerState, legacyTimer } from "@/lib/timer/machine";
import { asSpontaneous } from "@/lib/spontaneous/schema";
import { taskMinutes } from "@/lib/timer/suggest";
import type { TimerState } from "@/lib/timer/types";
import { intervalToDurationObject } from "@/utils/utils";

/** One running task (active / paused) of the user, with what the goal notices need. */
export interface GoalWatch {
    recordId: number;
    projectId: string;
    projectName: string;
    taskName: string;
    timer: TimerState;
    /** the task's time_limit (ms; 0 = none) */
    taskGoalMs: number;
    /** the project's daily goal (ms; 0 = none) */
    dailyGoalMs: number;
    /** today's focus of the project's other records (ms) */
    todayOtherFocusMs: number;
}

export interface GoalWatchResult {
    watches: GoalWatch[];
    /** server clock, to correct the client's (timer timestamps are server time) */
    serverNow: number;
}

type Row = {
    id: number | string;
    project_id: string;
    status: string;
    duration: number | null;
    updated_at: string;
    timer: unknown;
    spontaneous: unknown;
    nodes: { task_name: string | null; time_limit: string | null } | { task_name: string | null; time_limit: string | null }[] | null;
    projects: { name: string | null; daily_time_goal: string | null } | { name: string | null; daily_time_goal: string | null }[] | null;
};

const one = <T,>( v: T | T[] | null ): T | null => Array.isArray( v ) ? ( v[ 0 ] ?? null ) : v;

/**
 * The user's running tasks in every project, for the goal notices on every page.
 * Returns an empty list when signed out or on any error (never throws).
 */
export async function getRunningGoalWatches(): Promise<GoalWatchResult> {

    const empty: GoalWatchResult = { watches: [], serverNow: Date.now() };

    try {

        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if( !user ) return empty;

        const { data, error } = await supabase
            .from( "records" )
            .select( "id, project_id, status, duration, updated_at, timer, spontaneous, nodes ( task_name, time_limit ), projects ( name, daily_time_goal )" )
            .eq( "user_id", user.id )
            .in( "status", [ "active", "paused" ] );

        if( error || !data ) return empty;

        const todayKey = scheduleTodayKey();

        const watches = await Promise.all( ( data as unknown as Row[] ).map( async ( row ): Promise<GoalWatch | null> => {

            const now = Date.now();
            const timer = asTimerState( row.timer )
                ?? legacyTimer( Number( row.duration ) || 0, row.status === "active", new Date( row.updated_at ).getTime(), now );

            // a 単発タスク has no node: its snapshot holds the name and the time limit
            const node = one( row.nodes ) ?? ( () => { const sp = asSpontaneous( row.spontaneous ); return sp ? { task_name: sp.task_name, time_limit: sp.time_limit } : null; } )();
            const project = one( row.projects );
            const recordId = Number( row.id );

            const todayOtherFocusMs = await loadTodayFocusMs( supabase, row.project_id, todayKey, { excludeRecordId: recordId } ).catch( () => 0 );

            return {
                recordId,
                projectId: row.project_id,
                projectName: project?.name ?? "プロジェクト",
                taskName: node?.task_name ?? "タスク",
                timer,
                taskGoalMs: node?.time_limit ? Math.round( taskMinutes( intervalToDurationObject( node.time_limit ) ) * 60_000 ) : 0,
                dailyGoalMs: Math.round( intervalToMinutes( project?.daily_time_goal ) * 60_000 ),
                todayOtherFocusMs,
            };

        } ) );

        return { watches: watches.filter( ( w ): w is GoalWatch => w !== null ), serverNow: Date.now() };

    } catch {

        return empty;

    }

}
