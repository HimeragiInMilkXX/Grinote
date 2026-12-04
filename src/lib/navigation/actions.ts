"use server";

import { loadUnclaimedMailbox } from "@/lib/inventory/data";
import { createClient, requireUser } from "@/utils/supabase/server";

export type NavStatus = {
    /** a task is running or its report is pending (red dot on ライブタスク) */
    hasOpenTask: boolean;
    /** unclaimed mailbox rewards (red dot on キャラクター) */
    unclaimed: number;
};

/**
 * Everything the project navigation shows, in one round trip.
 * Server actions run one at a time per client, so three separate calls on every page switch
 * delayed the user's next action on slow networks. Never throws.
 */
export async function getNavStatus( projectId: string ): Promise<NavStatus> {

    try {

        const supabase = await createClient();
        await requireUser( supabase );

        const [ open, unclaimed ] = await Promise.all( [
            supabase.from( "records" ).select( "id" ).eq( "project_id", projectId ).in( "status", [ "active", "paused", "reviewing" ] ).limit( 1 ),
            loadUnclaimedMailbox( supabase, projectId ).then( items => items.length ).catch( () => 0 ),
        ] );

        return { hasOpenTask: !open.error && ( open.data?.length ?? 0 ) > 0, unclaimed };

    }
    catch {

        return { hasOpenTask: false, unclaimed: 0 };

    }

}
