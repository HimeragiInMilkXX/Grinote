import LogoutButton from "@/components/auth/logout-button";
import DashboardProjectList from "@/components/project/dashboard-project-list";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/utils/supabase/server";
import { CalendarDays, Plus } from "lucide-react";
import Link from "next/link";
import { hasDoneIntroduction } from "./serverActions";
import ApproachTutorialDialog from "@/components/tutorial/approach/approach-tutorial-dialog";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";

const Dashboard = async () => {

    const supabase = await createClient();

    const user = await redirectIfNotAuthenticated( "/login" );
    
    const { data: projects, error: projectError } = await supabase.from('projects').select('*, characters ( * )').eq("user_id", user?.id)

    if( projectError ) throw projectError;

    const isIntroductionDone = await hasDoneIntroduction();

    return (
        <div className="flex w-full max-w-2xl flex-col gap-3 px-4">

            <section className="flex items-center justify-between gap-6">
                <h2 className="text-xl"> Grinoteへようこそ </h2>
                <div className="flex items-center gap-1.5">
                    <Link href="/calendar" className={buttonVariants({ variant: "secondary" })} aria-label="カレンダー" title="カレンダー">
                        <CalendarDays/>
                    </Link>
                    <Link href="/project/new/goal" className={buttonVariants({ variant: "secondary" })} >
                        <Plus className=""/>
                    </Link>
                    <LogoutButton/>
                </div>
            </section>

            <DashboardProjectList projects={projects} />
            <ApproachTutorialDialog isIntroductionDone={isIntroductionDone}/>

        </div>
    )
}

export default Dashboard
