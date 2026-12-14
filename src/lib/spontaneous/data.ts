import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { entriesForDay, pendingCount } from "@/lib/schedule/days";
import { loadScheduleView } from "@/lib/schedule/data";
import { canStartSpontaneous, spontaneousBlock, type SpontaneousBlock } from "./gate";

export interface SpontaneousGate {
    canStart: boolean;
    todayPending: number;
    hasOpenRecord: boolean;
    block: SpontaneousBlock | null;
}

const CLOSED: SpontaneousGate = { canStart: false, todayPending: 0, hasOpenRecord: false, block: "open_record" };

/**
 * May a 単発タスク start in this project now? Never throws: when the schedule or the records can't
 * be read the answer is "no" (the entry points just stay hidden).
 */
export async function loadSpontaneousGate( supabase: SupabaseClient, projectId: string ): Promise<SpontaneousGate> {

    try {

        const [ view, open, project ] = await Promise.all( [
            loadScheduleView( supabase, projectId ),
            supabase.from( "records" ).select( "id" ).eq( "project_id", projectId ).in( "status", [ "active", "paused", "reviewing" ] ).limit( 1 ),
            supabase.from( "projects" ).select( "status" ).eq( "id", projectId ).maybeSingle(),
        ] );

        if( !view || open.error || project.data?.status !== "active" ) return CLOSED;

        const todayPending = pendingCount( entriesForDay( view.entries, view.todayKey, view.todayKey ) );
        const hasOpenRecord = ( open.data?.length ?? 0 ) > 0;
        const input = { todayPending, hasOpenRecord };

        return { canStart: canStartSpontaneous( input ), todayPending, hasOpenRecord, block: spontaneousBlock( input ) };

    } catch( e ) {

        console.error( "[spontaneous] loadSpontaneousGate", e instanceof Error ? e.message : e );
        return CLOSED;

    }

}
