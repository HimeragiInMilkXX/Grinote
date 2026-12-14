import { PROJECT_WITH_ROSTER, projectWithRoster } from "@/lib/character/roster-data";
import DashboardProjectList from "@/components/project/dashboard-project-list";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/utils/supabase/server";
import { CalendarDays, Plus } from "lucide-react";
import Link from "next/link";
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

    const isIntroductionDone = TUTORIAL_ENABLED ? await hasDoneIntroduction() : true;

    return (
        <div className="flex w-full max-w-2xl flex-col gap-3 px-4">

            <section className="flex items-center justify-between gap-6 pr-14 md:pr-0">
                <h2 className="text-xl"> Grinoteへようこそ </h2>
                <div className="flex items-center gap-1.5">
                    <Link href="/calendar" className={buttonVariants({ variant: "secondary" })} aria-label="カレンダー" title="カレンダー">
                        <CalendarDays/>
                    </Link>
                    <Link href="/project/new/goal" className={buttonVariants({ variant: "secondary" })} >
                        <Plus className=""/>
                    </Link>
                </div>
            </section>

            <DashboardProjectList projects={projects.map( projectWithRoster )} />
            { TUTORIAL_ENABLED && <ApproachTutorialDialog isIntroductionDone={isIntroductionDone}/> }

        </div>
    )
}

export default Dashboard
