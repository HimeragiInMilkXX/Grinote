"use server";

import { createActionClient } from "@/utils/supabase/actions";
import { requireUser } from "@/utils/supabase/server";

/**
 * Stamps `projects.last_opened_at` (the project list is ordered by it). Best-effort: never throws.
 * The column is outside the settings guard, so it can change while a task is active.
 */
export async function markProjectOpened( project_id: string ): Promise<void> {

    try {

        const supabase = await createActionClient();
        const user = await requireUser( supabase );

        const { error } = await supabase
            .from( "projects" )
            .update( { last_opened_at: new Date().toISOString() } )
            .eq( "id", project_id )
            .eq( "user_id", user.id );

        if( error ) console.warn( "[projects] last_opened_at", error.message );

    } catch( e ) {

        console.warn( "[projects] markProjectOpened", e instanceof Error ? e.message : e );

    }

}
