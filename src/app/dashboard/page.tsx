import { PROJECT_WITH_ROSTER, projectWithRoster } from "@/lib/character/roster-data";
import DashboardProjectList from "@/components/project/dashboard-project-list";
import { CALENDAR_TIMEZONE } from "@/lib/calendar/config";
import { loadProjectListStats } from "@/lib/projects/list-stats";
import { dateKeyInZone } from "@/lib/rewards/streaks";
import { createClient } from "@/utils/supabase/server";
import { hasDoneIntroduction } from "./serverActions";
import ApproachTutorialDialog from "@/components/tutorial/approach/approach-tutorial-dialog";
import { TUTORIAL_ENABLED } from "@/lib/tutorial/config";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";

const Dashboard = async () => {

    const supabase = await createClient();

    const user = await redirectIfNotAuthenticated( "/login" );

    // the project opened last comes first (projects.last_opened_at, stamped by the project layout)
    const { data: projects, error: projectError } = await supabase.from('projects').select(PROJECT_WITH_ROSTER).eq("user_id", user?.id)
        .order( "last_opened_at", { ascending: false, nullsFirst: false } )
        .order( "created_at", { ascending: false } )

    if( projectError ) throw projectError;

    const list = projects.map( projectWithRoster );
    const [ stats, isIntroductionDone ] = await Promise.all( [
        loadProjectListStats( supabase, list, dateKeyInZone( new Date(), CALENDAR_TIMEZONE ) ),
        TUTORIAL_ENABLED ? hasDoneIntroduction() : Promise.resolve( true ),
    ] );

    return (
        <>
            <DashboardProjectList projects={list} stats={stats}/>
            { TUTORIAL_ENABLED && <ApproachTutorialDialog isIntroductionDone={isIntroductionDone}/> }
        </>
    )
}

export default Dashboard
