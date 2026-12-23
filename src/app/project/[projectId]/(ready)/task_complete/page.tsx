import { OnAirRecord } from "@/types/records";
import { getRecord } from "./serverActions";
import { redirect } from "next/navigation";
import TaskCompleteScreen from "@/components/project/task-complete/task-complete-screen";
import { getProject } from "@/lib/projects";
import { asRewardBreakdown, msToMinutes } from "@/lib/rewards/breakdown";
import NextActionPrompt from "@/components/next-action/next-action-prompt";
import { loadNextActionSummary } from "@/lib/next-action/data";
import { NEXT_ACTION_ENABLED } from "@/lib/next-action/config";
import { createClient, requireUser } from "@/utils/supabase/server";
import { asTaskLoot } from "@/lib/inventory/loot";
import { loadInventoryView } from "@/lib/inventory/data";
import { asSpontaneous } from "@/lib/spontaneous/schema";
import { completionPercent, type WeekPhaseNode } from "@/lib/projects/week-progress";
import { taskMinutes } from "@/lib/timer/suggest";

const ProjectTaskCompletePage = async ( { searchParams, params }: PageProps<"/project/[projectId]/task_complete"> ) => {

    const { recordId } = await searchParams;
    const { projectId } = await params;

    if( typeof recordId !== "string" ) redirect( `/project/${projectId}/dashboard` );

    const supabase = await createClient();

    const [ record, project, nextAction, user ]: [ OnAirRecord, Project, Awaited<ReturnType<typeof loadNextActionSummary>>, Awaited<ReturnType<typeof requireUser>> ] = await Promise.all( [
        getRecord( Number(recordId), projectId ),
        getProject( projectId ),
        loadNextActionSummary( supabase, projectId ),
        requireUser( supabase ),
    ] );

    // a 単発タスク has no node: its snapshot holds the name
    const spontaneous = record.node_id ? null : asSpontaneous( record.spontaneous );
    const taskName = record.nodes?.task_name ?? spontaneous?.task_name ?? "";

    const breakdown = asRewardBreakdown( record.reward_breakdown );

    // XP was awarded at completion. First visit: animate before -> after. Revisit: show the result.
    const firstView = !record.reward_redeemed;
    const character = project.roster.find( row => row.id === breakdown?.characterId ) ?? project.activeCharacter;
    const initTotalXp = breakdown ? ( firstView ? breakdown.before.totalXp : breakdown.after.totalXp ) : Number( character.growth_xp );
    // after - before also covers loot bonus XP (duplicate recipes)
    const xpGained = breakdown && firstView ? breakdown.after.totalXp - breakdown.before.totalXp : 0;
    const xp = breakdown ? breakdown.awardedXp + ( breakdown.bonusXp ?? 0 ) : Number( record.xp_change ) || 0;

    const loot = asTaskLoot( record.loot );
    const inventory = loot?.mailbox.length ? await loadInventoryView( supabase, projectId, user.id ).catch( () => null ) : null;

    // progress of the phase (same rule as the dashboard's 全体%): after this task, and what this task added
    let progress: { percent: number; delta: number } | null = null;

    if( record.phase_id ) {

        const [ nodesRes, recordsRes ] = await Promise.all( [
            supabase.from( "nodes" ).select( "id, isLoop, repetitions_required" ).eq( "project_id", projectId ).eq( "phase_id", record.phase_id ),
            supabase.from( "records" ).select( "id, node_id" ).eq( "project_id", projectId ).eq( "phase_id", record.phase_id ).eq( "status", "completed" ),
        ] );

        if( !nodesRes.error && !recordsRes.error ) {

            const nodes = ( nodesRes.data ?? [] ) as WeekPhaseNode[];
            const done = ( recordsRes.data ?? [] ) as { id: number; node_id: string | null }[];
            const after = completionPercent( nodes, done.map( r => r.node_id ) );
            const before = completionPercent( nodes, done.filter( r => r.id !== record.id ).map( r => r.node_id ) );

            if( after !== null && before !== null ) progress = { percent: after, delta: Math.max( 0, after - before ) };

        }

    }

    const focusMinutes = msToMinutes( Number( record.duration ) || 0 );
    const estimate = record.nodes ? taskMinutes( record.nodes.time_limit ) : 0;
    const work = { minutes: focusMinutes, deltaMinutes: estimate > 0 ? Math.round( focusMinutes - estimate ) : null };

    return (
        <TaskCompleteScreen
            projectId={projectId}
            record={record}
            taskName={taskName}
            character={character}
            characterName={character.characters?.name ?? ""}
            givenName={character.given_name}
            initTotalXp={initTotalXp}
            xpGained={xpGained}
            breakdown={breakdown}
            xp={xp}
            loot={loot}
            inventory={inventory}
            firstView={firstView}
            progress={progress}
            work={work}
            extra={ NEXT_ACTION_ENABLED ? <NextActionPrompt
                projectId={projectId}
                autoOpen={ firstView && nextAction.scheduleGate.allowed }
                candidateCount={nextAction.candidateCount}
                saved={nextAction.saved}
                todayKey={nextAction.todayKey}/> : null }
        />
    )
}

export default ProjectTaskCompletePage
