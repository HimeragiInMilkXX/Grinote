import { redirect } from "next/navigation";
import SpontaneousTaskFlow from "@/components/project/spontaneous/spontaneous-task-flow";
import { loadSpontaneousGate } from "@/lib/spontaneous/data";
import { getProject } from "@/lib/projects";
import { createClient } from "@/utils/supabase/server";

/** 単発タスク: define a one-time task on the spot (only when today's scheduled tasks are done). */
const ProjectPageSpontaneous = async ( { params }: PageProps<"/project/[projectId]/spontaneous"> ) => {

    const { projectId } = await params;

    if( ( await getProject( projectId ) ).status !== "active" ) redirect( `/project/${projectId}/dashboard` );
    const supabase = await createClient();
    const gate = await loadSpontaneousGate( supabase, projectId );

    // a report waits, a task runs, or today's plan isn't finished: back to where the user can act
    if( !gate.canStart ) {
        if( gate.hasOpenRecord ) redirect( `/project/${projectId}/onair` );
        redirect( `/project/${projectId}/dashboard` );
    }

    // Lightweight node labels for the subtle faded tree backdrop behind `SelectTimer` (`2228:7312`).
    const { data: nodes } = await supabase
        .from( "nodes" )
        .select( "task_name" )
        .eq( "project_id", projectId )
        .limit( 8 );

    const backdropTasks = ( nodes ?? [] )
        .map( row => String( row.task_name ?? "" ).trim() )
        .filter( Boolean );

    return <SpontaneousTaskFlow projectId={projectId} backdropTasks={backdropTasks}/>;

};

export default ProjectPageSpontaneous;
