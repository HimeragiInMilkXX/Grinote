import type { SupabaseClient } from "@supabase/supabase-js";
import { asMiniToolsUsage, hasMiniToolsUsage, type MiniToolsUsage } from "./schema";

/**
 * What the mini tools recorded for these records (only the ones that were used), for the journey
 * and the assistant. Never throws: on an error the journey simply shows nothing.
 */
export async function loadMiniToolsForRecords( supabase: SupabaseClient, recordIds: readonly number[] ): Promise<Map<number, MiniToolsUsage>> {

    const out = new Map<number, MiniToolsUsage>();
    if( recordIds.length === 0 ) return out;

    try {

        const { data, error } = await supabase
            .from( "record_mini_tools" )
            .select( "record_id, counter, calculator, timer_runs" )
            .in( "record_id", [ ...recordIds ] );

        if( error || !data ) return out;

        for( const row of data as { record_id: number | string }[] ) {
            const usage = asMiniToolsUsage( row );
            if( hasMiniToolsUsage( usage ) ) out.set( Number( row.record_id ), usage );
        }

    } catch( e ) {

        console.error( "[mini-tools] loadMiniToolsForRecords", e instanceof Error ? e.message : e );

    }

    return out;

}
