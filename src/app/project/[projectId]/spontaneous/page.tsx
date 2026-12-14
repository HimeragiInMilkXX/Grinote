import { redirect } from "next/navigation";
import PageShell from "@/components/layout/page-shell";
import SpontaneousTaskFlow from "@/components/project/spontaneous/spontaneous-task-flow";
import { loadSpontaneousGate } from "@/lib/spontaneous/data";
import { getProject } from "@/lib/projects";
import { createClient } from "@/utils/supabase/server";

/** 単発タスク: define a one-time task on the spot (only when today's scheduled tasks are done). */
const ProjectPageSpontaneous = async ( { params }: PageProps<"/project/[projectId]/spontaneous"> ) => {

    const { projectId } = await params;

    if ((await getProject(projectId)).status !== "active") redirect(`/project/${projectId}/dashboard`);
    const supabase = await createClient();
    const gate = await loadSpontaneousGate( supabase, projectId );

    // a report waits, a task runs, or today's plan isn't finished: back to where the user can act
    if( !gate.canStart ) {
        if( gate.hasOpenRecord ) redirect( `/project/${projectId}/onair` );
        redirect( `/project/${projectId}/dashboard` );
    }

    return (
        <PageShell size="lg" className="items-center">
            <SpontaneousTaskFlow projectId={projectId}/>
        </PageShell>
    );

};

export default ProjectPageSpontaneous;
