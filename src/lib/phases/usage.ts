import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { JUDGE_CAP, SCORE_CAP } from "./relevance/config";

export type AiUsageKind = "score" | "judge";
const caps: Record<AiUsageKind, number> = { score: SCORE_CAP, judge: JUDGE_CAP };

/** Runs left today (Tokyo day) for the project. */
export async function remainingRuns( supabase: SupabaseClient, projectId: string, kind: AiUsageKind ): Promise<number> {
    const today = new Intl.DateTimeFormat( "sv-SE", { timeZone: "Asia/Tokyo" } ).format( new Date() );
    const { data, error } = await supabase.from( "phase_ai_usage" ).select( "count" )
        .eq( "project_id", projectId ).eq( "day", today ).eq( "kind", kind ).maybeSingle();
    if( error ) throw new Error( error.message );
    return Math.max( 0, caps[ kind ] - ( data?.count ?? 0 ) );
}

/** Consumes one run after a successful model call. Returns the runs left, or null when the cap was hit meanwhile. */
export async function consumeRun( supabase: SupabaseClient, projectId: string, kind: AiUsageKind ): Promise<number | null> {
    const { data, error } = await supabase.rpc( "phase_ai_usage_consume", { p_project_id: projectId, p_kind: kind } );
    if( error ) {
        if( error.message === "phase_ai_limit_reached" ) return null;
        throw new Error( error.message );
    }
    return data as number;
}
