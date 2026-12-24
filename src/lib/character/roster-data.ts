import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { activeCharacterOf, type ProjectCharacter } from "./roster";

export const PROJECT_WITH_ROSTER = "*, project_characters ( *, characters ( * ) )";

export async function loadCharacterCatalog(supabase: SupabaseClient): Promise<CharacterSummary[]> {
    const { data, error } = await supabase.from("characters")
        .select("id, name, group, description, preferred_foods, disliked_foods, rive_model, thumbnail, growth_step, rive_stage_levels").order("id");
    if (error) throw new Error(error.message);
    return data as CharacterSummary[];
}

type ProjectWithRosterRow = Omit<Project, "activeCharacter" | "roster"> & { project_characters: ProjectCharacter[] };

export function projectWithRoster( row: ProjectWithRosterRow ): Project {

    const { project_characters: roster, ...project } = row;
    return { ...project, roster, activeCharacter: activeCharacterOf( roster ) };

}

export async function loadCharacterRoster( supabase: SupabaseClient, projectId: string, userId: string ): Promise<ProjectCharacter[]> {

    const { data, error } = await supabase.from( "project_characters" ).select( "*, characters ( * )" )
        .eq( "project_id", projectId ).eq( "user_id", userId ).order( "slot" );
    if( error ) throw new Error( error.message );
    return data as ProjectCharacter[];

}
