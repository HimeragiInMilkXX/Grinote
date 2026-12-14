"use server";

import { loadProjectPhase } from "@/lib/phases/data";
import { createClient } from "@/utils/supabase/server";
import { createActionClient } from "@/utils/supabase/actions";
import { errorText } from "@/lib/errors/display";
import { applyPatch, asMiniToolsUsage, asTimerRun, emptyUsage, type MiniToolsPatch, type MiniToolsUsage } from "./schema";

/** The project's open record (active / paused) and what its mini tools recorded so far. */
export interface MiniToolsState {
    recordId: number;
    projectId: string;
    usage: MiniToolsUsage;
}

export type SaveMiniToolsResult =
    | { ok: true; usage: MiniToolsUsage }
    | { ok: false; message: string };

const isUuid = ( v: unknown ): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test( v );

/**
 * The open record of this project with its mini-tool usage, or null when no task is running (the
 * client then closes every window). Never throws: on an error it answers null and the client keeps
 * what it had until the next reload.
 */
export async function getMiniToolsState( projectId: string ): Promise<MiniToolsState | null | undefined> {

    try {

        if( !isUuid( projectId ) ) return null;

        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if( !user ) return null;

        const phase = await loadProjectPhase( supabase, projectId );
        if( !phase ) return null;
        const { data: record, error } = await supabase
            .from( "records" )
            .select( "id" )
            .eq( "user_id", user.id )
            .eq( "project_id", projectId )
            .eq( "phase_id", phase.id )
            .in( "status", [ "active", "paused" ] )
            .order( "id", { ascending: false } )
            .limit( 1 )
            .maybeSingle();

        // undefined = could not tell (keep the current state); null = no open record
        if( error ) return undefined;
        if( !record ) return null;

        const { data: row, error: rowError } = await supabase
            .from( "record_mini_tools" )
            .select( "counter, calculator, timer_runs" )
            .eq( "record_id", record.id )
            .maybeSingle();

        if( rowError ) return undefined;

        return { recordId: Number( record.id ), projectId, usage: row ? asMiniToolsUsage( row ) : emptyUsage() };

    } catch( e ) {

        console.error( "[mini-tools] getMiniToolsState", e instanceof Error ? e.message : e );
        return undefined;

    }

}

/** What the user sees for a database error of the guard trigger or the RLS. */
function describeSaveError( e: unknown ): string {

    const text = e instanceof Error ? e.message : typeof e === "object" && e !== null && "message" in e ? String( ( e as { message: unknown } ).message ) : "";

    if( text.includes( "mini_tools_record_not_open" ) ) return "このタスクは終了しているため、ミニツールの記録は保存できません";
    if( text.includes( "mini_tools_locked_field" ) ) return "ミニツールの記録を保存できませんでした";

    return errorText( e, "ミニツールの記録を保存できませんでした" );

}

/** Only the known parts of a patch, so a hand-made request can't write anything else. */
function cleanPatch( raw: unknown ): MiniToolsPatch {

    if( typeof raw !== "object" || raw === null ) return {};

    const p = raw as Record<string, unknown>;
    const out: MiniToolsPatch = {};

    if( p.counter !== undefined ) out.counter = Number( p.counter );

    if( typeof p.calculatorDelta === "object" && p.calculatorDelta !== null ) {
        const d = p.calculatorDelta as Record<string, unknown>;
        out.calculatorDelta = { opens: Number( d.opens ?? 0 ), calculations: Number( d.calculations ?? 0 ) };
    }

    const run = asTimerRun( p.timerRun );
    if( run ) out.timerRun = run;

    return out;

}

/**
 * Saves part of the record's mini-tool usage (counter value, calculator figures to add, one timer
 * run to append). The DB guard allows it only for the user's own active / paused record.
 */
export async function saveMiniToolsUsage( recordId: number, projectId: string, patch: MiniToolsPatch ): Promise<SaveMiniToolsResult> {

    try {

        if( !Number.isSafeInteger( recordId ) || recordId <= 0 || !isUuid( projectId ) ) return { ok: false, message: "ミニツールの記録を保存できませんでした" };

        const supabase = await createActionClient();
        const { data: { user } } = await supabase.auth.getUser();
        if( !user ) return { ok: false, message: "ログインしてください" };

        const { data: row, error: readError } = await supabase
            .from( "record_mini_tools" )
            .select( "counter, calculator, timer_runs" )
            .eq( "record_id", recordId )
            .maybeSingle();

        if( readError ) return { ok: false, message: describeSaveError( readError ) };

        const next = applyPatch( row ? asMiniToolsUsage( row ) : emptyUsage(), cleanPatch( patch ) );

        const { error } = await supabase
            .from( "record_mini_tools" )
            .upsert( {
                record_id: recordId,
                project_id: projectId,
                user_id: user.id,
                counter: next.counter,
                calculator: next.calculator,
                timer_runs: next.timerRuns,
            }, { onConflict: "record_id" } );

        if( error ) return { ok: false, message: describeSaveError( error ) };

        return { ok: true, usage: next };

    } catch( e ) {

        console.error( "[mini-tools] saveMiniToolsUsage", e instanceof Error ? e.message : e );
        return { ok: false, message: describeSaveError( e ) };

    }

}
