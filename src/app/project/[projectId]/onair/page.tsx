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
import OnAirTaskDetail from "@/components/project/onair/onair-task-detail";
import { createClient } from "@/utils/supabase/server";
import { loadScheduleView, loadTodayFocusMs, scheduleTodayKey } from "@/lib/schedule/data";
import { entriesForDay } from "@/lib/schedule/days";
import { isPending } from "@/lib/schedule/rules";
import { intervalToMinutes } from "@/lib/rewards/breakdown";
import { taskMinutes } from "@/lib/timer/suggest";
import type { OnAirGoals } from "@/components/project/onair/onair-timer";
import OnAirSpontaneousPanel from "@/components/project/onair/onair-spontaneous-panel";
import { asSpontaneous } from "@/lib/spontaneous/schema";
import { intervalToDurationObject } from "@/utils/utils";

const ProjectPageOnAir = async ( { searchParams, params }: PageProps<"/project/[projectId]/onair"> ) => {

    const query = await searchParams;

    const nodeId = typeof query.nodeId === "string" ? query.nodeId : undefined;

    const { projectId } = await params;

    const project = await getProject(projectId);
    if (project.status !== "active") redirect(`/project/${projectId}/dashboard`);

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

    // a 単発タスク has no node: its snapshot is the task
    const spontaneous = activeTask.node_id ? null : asSpontaneous( activeTask.spontaneous );
    if( !activeTask.node_id && !spontaneous ) redirect( `/project/${projectId}/dashboard` );

    const nodeId_ = activeTask.node_id;

    const supabase = await createClient();
    const todayKey = scheduleTodayKey();
    const parentId = activeTask.nodes?.parent_node_id ?? null;

    // the extras are best-effort: the timer must show even when one of them fails
    const [ linkedMaterials, todayOtherFocusMs, schedule, parent ]: [ MaterialSummary[], number, Awaited<ReturnType<typeof loadScheduleView>>, { task_name: string; isRoot: boolean } | null ] = await Promise.all( [
        nodeId_ ? getNodeLinks( projectId, nodeId_ ).catch( (): MaterialSummary[] => [] ) : Promise.resolve( [] as MaterialSummary[] ),
        loadTodayFocusMs( supabase, projectId, todayKey, { excludeRecordId: activeTask.id } ).catch( () => 0 ),
        loadScheduleView( supabase, projectId ).catch( () => null ),
        parentId
            ? Promise.resolve( supabase.from( "nodes" ).select( "task_name, isRoot" ).eq( "id", parentId ).maybeSingle() ).then( r => r.data as { task_name: string; isRoot: boolean } | null, () => null )
            : Promise.resolve( null ),
    ] );

    const goals: OnAirGoals = {
        taskGoalMs: activeTask.nodes
            ? Math.round( taskMinutes( activeTask.nodes.time_limit ) * 60_000 )
            : spontaneous?.time_limit ? Math.round( taskMinutes( intervalToDurationObject( spontaneous.time_limit ) ) * 60_000 ) : 0,
        dailyGoalMs: intervalToMinutes( project.daily_time_goal ) * 60_000,
        todayOtherFocusMs,
    };

    const todayPlanned = schedule && nodeId_
        ? entriesForDay( schedule.entries, schedule.todayKey, schedule.todayKey ).filter( e => isPending( e ) && e.nodeId === nodeId_ ).length
        : 0;

    return (
        <PageShell size="xl" className="items-center gap-6">
            {/* character on the left, the timer next to it */}
            <div className="flex w-full flex-col items-center justify-center gap-6 md:flex-row md:items-start">
                <OnAirCharacter project={project}/>
                <OnAirTimer activeTask={activeTask} serverNow={Date.now()} goals={goals}/>
            </div>
            <div className="grid w-full max-w-4xl gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                { activeTask.nodes && <OnAirTaskDetail task={activeTask.nodes} parentName={ parent && !parent.isRoot ? parent.task_name : null } todayPlanned={todayPlanned}/> }
                { spontaneous && <OnAirTaskDetail spontaneous task={{ task_name: spontaneous.task_name, description: spontaneous.description ?? "", time_limit: spontaneous.time_limit ? intervalToDurationObject( spontaneous.time_limit ) : { hours: 0, minutes: 0, seconds: 0 } }} todayPlanned={0}/> }
                { nodeId_
                    ? <OnAirLinkedMaterials project_id={projectId} node_id={nodeId_} initialMaterials={linkedMaterials}/>
                    : spontaneous && <OnAirSpontaneousPanel name={spontaneous.task_name} description={spontaneous.description}/> }
            </div>
        </PageShell>
    )
}

export default ProjectPageOnAir
