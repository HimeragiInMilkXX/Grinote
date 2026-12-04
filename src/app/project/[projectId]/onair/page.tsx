import PageShell from "@/components/layout/page-shell";
import { redirect } from "next/navigation";
import { getActiveTask, getPendingReport, getTaskFromNode } from "./serverActions";
import { OnAirRecord } from "@/types/records";
import OnAirTimer from "@/components/project/onair/onair-timer";
import OnAirCharacter from "@/components/project/character/onair-character";
import { getProject } from "@/lib/projects";
import { getNodeLinks } from "../materials/serverActions";
import OnAirLinkedMaterials from "@/components/project/onair/onair-linked-materials";
import { MaterialSummary } from "@/types/materials";
import TimerStartPanel from "@/components/project/onair/timer/timer-start-panel";

const ProjectPageOnAir = async ( { searchParams, params }: PageProps<"/project/[projectId]/onair"> ) => {

    const query = await searchParams;

    const nodeId = typeof query.nodeId === "string" ? query.nodeId : undefined;

    const { projectId } = await params;

    // a finished task waits for its report before anything else can start
    const [ pendingReport, activeTask ]: [ Awaited<ReturnType<typeof getPendingReport>>, OnAirRecord | null ] = await Promise.all( [ getPendingReport( projectId ), getActiveTask( projectId ) ] );
    if( pendingReport ) redirect( `/project/${projectId}/task_report?recordId=${pendingReport.id}` );

    if( !activeTask ) {

        // started from the tree: pick a timer first (the record is created by startTask)
        if( nodeId ) {

            const task = await getTaskFromNode( nodeId, projectId ).catch( () => null );

            if( task?.isAction && !task.isCompleted ) {

                return (
                    <PageShell size="lg" className="items-center">
                        <TimerStartPanel projectId={projectId} nodeId={nodeId} taskName={task.task_name}/>
                    </PageShell>
                );

            }

        }

        redirect(`/project/${projectId}/tree?isInitialEditMode=false`)

    }

    // a task is already running: the requested node can't start
    if( nodeId && nodeId !== activeTask.node_id ) redirect( `/project/${projectId}/onair` );

    const [ project, linkedMaterials ]: [ Project, MaterialSummary[] ] = await Promise.all( [
        getProject( projectId ),
        getNodeLinks( projectId, activeTask.node_id ).catch( (): MaterialSummary[] => [] ),
    ] );

    return (
        <PageShell size="xl" className="items-center gap-6">
            <div className="flex flex-wrap items-center justify-center gap-3">
                <OnAirCharacter project={project}/>
                <OnAirTimer activeTask={activeTask} serverNow={Date.now()}/>
            </div>
            <OnAirLinkedMaterials project_id={projectId} node_id={activeTask.node_id} initialMaterials={linkedMaterials}/>
        </PageShell>
    )
}

export default ProjectPageOnAir
