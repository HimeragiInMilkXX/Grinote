import NewProjectDetailsForm from "@/components/project/new/new-project-details-form";
import { loadCharacterCatalog } from "@/lib/character/roster-data";
import { pickDefaultColor } from "@/lib/projects/colors";
import { createClient } from "@/utils/supabase/server";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";

const NewProjectDetailsPage = async () => {

    const user = await redirectIfNotAuthenticated( "/login" );
    const supabase = await createClient();

    const [ { data }, characters ] = await Promise.all( [
        // preselect a color the user's other projects don't use yet
        supabase.from( "projects" ).select( "color" ).eq( "user_id", user.id ).order( "created_at" ),
        loadCharacterCatalog( supabase ),
    ] );

    const defaultColor = pickDefaultColor( ( data ?? [] ).map( row => row.color ) );

    return (

        <NewProjectDetailsForm defaultColor={defaultColor} characters={characters}/>

    );

};

export default NewProjectDetailsPage;
