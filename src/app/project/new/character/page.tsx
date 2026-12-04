import NewProjectCharacterPanel from "@/components/project/new/character/new-project-character-panel"
import { createClient } from "@/utils/supabase/server";

const NewProjectCharacterDefPage = async () => {

    const supabase = await createClient();

    const { data: characters, error } = await supabase.from( 'characters' ).select( "id, name, group, description, preferred_foods, disliked_foods, rive_model, thumbnail" ).order( "id" )

    if( error ) throw error;

    return (

        <NewProjectCharacterPanel characters={characters}/>

    )

}

export default NewProjectCharacterDefPage
