import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { buildLevelCurve, getLevelState } from "@/lib/character/level";
import { CHARACTER_LEVEL_CAP } from "@/lib/character/roster";
import { countWorkedTasks, progressPercent, todayStatus, type ProgressNode, type ProjectListStats } from "./list-summary";

const PAGE = 1000;

/** Every row of a query, page by page (PostgREST returns at most 1000 rows per request). */
async function fetchAll<T>( page: ( from: number, to: number ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> ): Promise<T[]> {

    const rows: T[] = [];

    for( let from = 0; ; from += PAGE ) {

        const { data, error } = await page( from, from + PAGE - 1 );
        if( error ) throw new Error( error.message );
        rows.push( ...( data ?? [] ) as T[] );
        if( !data || data.length < PAGE ) return rows;

    }

}

/** The numbers /dashboard shows for each project. Never throws: a project without them just shows the defaults. */
export async function loadProjectListStats( supabase: SupabaseClient, projects: readonly Project[], todayKey: string ): Promise<Record<string, ProjectListStats>> {

    const ids = projects.map( p => p.id );
    const stats: Record<string, ProjectListStats> = {};

    let nodes: ( ProgressNode & { project_id: string } )[] = [];
    let phases: { id: string; project_id: string }[] = [];
    let records: { project_id: string; node_id: string | null }[] = [];
    let items: { project_id: string; scheduled_for: string; done_at: string | null }[] = [];

    if( ids.length > 0 ) {

        const settled = await Promise.allSettled( [
            fetchAll<typeof nodes[ number ]>( ( from, to ) => supabase.from( "nodes" )
                .select( "project_id, phase_id, isAction, isRoot, isCompleted, isLoop, repetitions_required, repetitions_completed" )
                .in( "project_id", ids ).eq( "isAction", true ).eq( "isRoot", false ).order( "id" ).range( from, to ) ),
            fetchAll<typeof phases[ number ]>( ( from, to ) => supabase.from( "project_phases" ).select( "id, project_id" ).in( "project_id", ids ).eq( "status", "active" ).order( "id" ).range( from, to ) ),
            fetchAll<typeof records[ number ]>( ( from, to ) => supabase.from( "records" ).select( "project_id, node_id" ).in( "project_id", ids ).neq( "status", "abandoned" ).order( "id" ).range( from, to ) ),
            fetchAll<typeof items[ number ]>( ( from, to ) => supabase.from( "schedule_items" ).select( "project_id, scheduled_for, done_at" )
                .in( "project_id", ids ).lte( "scheduled_for", todayKey ).or( `done_at.is.null,scheduled_for.eq.${todayKey}` ).order( "id" ).range( from, to ) ),
        ] );

        const value = <T>( r: PromiseSettledResult<T[]>, label: string ): T[] => {

            if( r.status === "fulfilled" ) return r.value;
            console.error( `[dashboard] ${label}`, r.reason instanceof Error ? r.reason.message : r.reason );
            return [];

        };

        nodes = value( settled[ 0 ], "nodes" );
        phases = value( settled[ 1 ], "phases" );
        records = value( settled[ 2 ], "records" );
        items = value( settled[ 3 ], "schedule" );

    }

    for( const project of projects ) {

        const character = project.activeCharacter;
        const level = Number( character?.level ) || 1;
        const xp = !character ? 0 : level >= CHARACTER_LEVEL_CAP ? 1 : getLevelState( Number( character.growth_xp ) || 0, buildLevelCurve( character.characters?.growth_step ) ).progress;

        stats[ project.id ] = {
            progress: progressPercent( nodes.filter( n => n.project_id === project.id ), phases.find( p => p.project_id === project.id )?.id ?? null ),
            tasksWorked: countWorkedTasks( records.filter( r => r.project_id === project.id ) ),
            today: todayStatus( items.filter( i => i.project_id === project.id ), todayKey ),
            streak: Number( project.streak ) || 0,
            xp,
        };

    }

    return stats;

}
