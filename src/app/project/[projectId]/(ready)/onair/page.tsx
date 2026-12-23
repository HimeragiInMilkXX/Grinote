import { redirect } from "next/navigation";
import { getActiveTask, getPendingReport, getTaskFromNode } from "./serverActions";
import { OnAirRecord } from "@/types/records";
import OnAirScreen, { type OnAirGoals } from "@/components/project/onair/onair-screen";
import { getProject } from "@/lib/projects";
import { getNodeLinks } from "../materials/serverActions";
import { MaterialSummary } from "@/types/materials";
import TimerStartPanel from "@/components/project/onair/timer/timer-start-panel";
import { createClient, requireUser } from "@/utils/supabase/server";
import { taskMinutes } from "@/lib/timer/suggest";
import { loadInventorySummary } from "@/lib/inventory/data";
import { buildLevelCurve, getLevelState } from "@/lib/character/level";
import { CHARACTER_LEVEL_CAP } from "@/lib/character/roster";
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

                return <TimerStartPanel projectId={projectId} nodeId={nodeId} task={task}/>;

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
    const user = await requireUser( supabase );

    // the extras are best-effort: the timer must show even when one of them fails
    const [ linkedMaterials, inventory ]: [ MaterialSummary[], Awaited<ReturnType<typeof loadInventorySummary>> ] = await Promise.all( [
        nodeId_ ? getNodeLinks( projectId, nodeId_ ).catch( (): MaterialSummary[] => [] ) : Promise.resolve( [] as MaterialSummary[] ),
        // never throws (null when the inventory can't be read)
        loadInventorySummary( supabase, projectId, user.id ),
    ] );

    const goals: OnAirGoals = {
        taskGoalMs: activeTask.nodes
            ? Math.round( taskMinutes( activeTask.nodes.time_limit ) * 60_000 )
            : spontaneous?.time_limit ? Math.round( taskMinutes( intervalToDurationObject( spontaneous.time_limit ) ) * 60_000 ) : 0,
    };

    const character = project.activeCharacter;
    const level = Number( character.level ) || 1;
    const xpProgress = level >= CHARACTER_LEVEL_CAP ? 1 : getLevelState( Number( character.growth_xp ) || 0, buildLevelCurve( character.characters?.growth_step ) ).progress;

    const heading = spontaneous
        ? { spontaneous: true, task: { task_name: spontaneous.task_name, description: spontaneous.description ?? "" } }
        : { spontaneous: false, task: activeTask.nodes! };

    return (
        <OnAirScreen
            activeTask={activeTask}
            serverNow={Date.now()}
            goals={goals}
            project={project}
            characterName={character.characters?.name ?? ""}
            givenName={character.given_name}
            level={level}
            xpProgress={xpProgress}
            streak={inventory?.streak ?? null}
            dailyStreak={inventory?.dailyStreak ?? 0}
            heading={heading}
            nodeId={nodeId_}
            linkedMaterials={linkedMaterials}
        />
    )
}

export default ProjectPageOnAir
