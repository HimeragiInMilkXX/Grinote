"use server";

import { createClient, requireUser } from "@/utils/supabase/server";
import { grantStarterPack } from "@/lib/inventory/actions";

export const updateTutorialProgress = async ( project_id: string, index: number ) => {

    const supabase = await createClient();

    const user = await requireUser( supabase );

    // Check if the desired update progress is already completed
    const { data: previousProgress, error: previousProgressError } = await supabase
        .from( "projects" )
        .select( "tutorial_progress" )
        .eq( "user_id", user.id )
        .eq( "id", project_id )
        .single()

    if( previousProgressError ) throw previousProgressError.message;

    if( previousProgress.tutorial_progress[index] ) return false;

    // Check if the previous is done, then update
    const newProgress = previousProgress.tutorial_progress;

    if( !( newProgress[ index - 1 ] || index - 1 < 0 ) ) return false;

    newProgress[index] = true;

    const { error: updateError } = await supabase
        .from( "projects" )
        .update({ tutorial_progress: newProgress })
        .eq( "user_id", user.id )
        .eq( "id", project_id )

    if( updateError ) throw updateError?.message;

    // finishing the tutorial gives the inventory starter pack (once)
    if( newProgress[newProgress.length - 1] )
        await grantStarterPack( project_id )

    return true

}
