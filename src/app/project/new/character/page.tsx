import NewProjectCharacterPanel from "@/components/project/new/character/new-project-character-panel"
import { loadCharacterCatalog } from "@/lib/character/roster-data";
import { createClient } from "@/utils/supabase/server";

const NewProjectCharacterDefPage = async () => {

    const supabase = await createClient();

    const characters = await loadCharacterCatalog( supabase );

    return (

        <NewProjectCharacterPanel characters={characters}/>

    )

}

export default NewProjectCharacterDefPage
