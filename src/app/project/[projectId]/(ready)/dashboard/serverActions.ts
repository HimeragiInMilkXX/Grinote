"use server";

import { REWARD_DAY_TIMEZONE } from "@/lib/rewards/config";
import { addDaysToKey, dateKeyInZone } from "@/lib/rewards/streaks";
import { buildWeekProgress, type WeekCompletion, type WeekDayProgress, type WeekPhaseNode } from "@/lib/projects/week-progress";
import { createClient, requireUser } from "@/utils/supabase/server";

const PAGE = 1000;

/** Progress of the 7 days from `weekStartKey` (a Monday, yyyy-MM-dd, Tokyo): tasks done per day and the cumulative project percent. */
export async function getWeekProgress( projectId: string, weekStartKey: string ): Promise<WeekDayProgress[]> {

    if( !/^\d{4}-\d{2}-\d{2}$/.test( weekStartKey ) ) throw new Error( "日付の形式が正しくありません。" );

    const supabase = await createClient();
    await requireUser( supabase );

    const dayKeys = Array.from( { length: 7 }, ( _, i ) => addDaysToKey( weekStartKey, i ) );

    // only the active phase counts (without one, e.g. a finished project, every task does)
    const { data: phase, error: phaseError } = await supabase.from( "project_phases" ).select( "id" ).eq( "project_id", projectId ).eq( "status", "active" ).maybeSingle();
    if( phaseError ) throw new Error( phaseError.message );

    let nodeQuery = supabase.from( "nodes" ).select( "id, isLoop, repetitions_required" ).eq( "project_id", projectId ).eq( "isAction", true ).eq( "isRoot", false );
    if( phase ) nodeQuery = nodeQuery.eq( "phase_id", phase.id );
    const { data: nodes, error: nodeError } = await nodeQuery;
    if( nodeError ) throw new Error( nodeError.message );

    const completions: WeekCompletion[] = [];

    for( let from = 0; ; from += PAGE ) {

        const { data, error } = await supabase.from( "records" ).select( "node_id, completed_at, updated_at" )
            .eq( "project_id", projectId ).eq( "status", "completed" ).order( "id" ).range( from, from + PAGE - 1 );
        if( error ) throw new Error( error.message );

        for( const r of data ?? [] ) {

            // records from before the reward engine have no completed_at
            const at = r.completed_at ?? r.updated_at;
            if( at ) completions.push( { node_id: r.node_id, day: dateKeyInZone( new Date( at ), REWARD_DAY_TIMEZONE ) } );

        }

        if( !data || data.length < PAGE ) break;

    }

    return buildWeekProgress( dayKeys, ( nodes ?? [] ) as WeekPhaseNode[], completions );

}
