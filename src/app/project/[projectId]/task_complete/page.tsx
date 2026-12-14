import { OnAirRecord } from "@/types/records";
import PageShell from "@/components/layout/page-shell";
import { getRecord } from "./serverActions";
import { redirect } from "next/navigation";
import { getMsFormatted } from "@/utils/utils";
import TimerSummaryView from "@/components/project/timer/timer-summary";
import { summarizeStoredTimer } from "@/lib/timer/summary";
import TaskCompleteCharacter from "@/components/project/character/task-complete-character";
import TaskRewardBreakdownCard from "@/components/project/task-complete/task-reward-breakdown";
import { getProject } from "@/lib/projects";
import { asRewardBreakdown } from "@/lib/rewards/breakdown";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import NextActionPrompt from "@/components/next-action/next-action-prompt";
import { loadNextActionSummary } from "@/lib/next-action/data";
import { NEXT_ACTION_ENABLED } from "@/lib/next-action/config";
import { createClient, requireUser } from "@/utils/supabase/server";
import TaskCompleteRewards from "@/components/project/task-complete/task-complete-rewards";
import { asTaskLoot } from "@/lib/inventory/loot";
import { loadInventoryView } from "@/lib/inventory/data";
import RemainingSchedule from "@/components/project/task-complete/remaining-schedule";
import { loadScheduleView, type ScheduleView } from "@/lib/schedule/data";
import { entriesForDay, overdueEntries } from "@/lib/schedule/days";
import { isPending } from "@/lib/schedule/rules";
import { loadProjectPhase } from "@/lib/phases/data";
import { PhaseReviewPrompt } from "@/components/project/roadmap/phase-review-prompt";
import { phaseHref } from "@/lib/phases/roadmap";
import { asSpontaneous } from "@/lib/spontaneous/schema";

const ProjectTaskCompletePage = async ( { searchParams, params }: PageProps<"/project/[projectId]/task_complete"> ) => {

    const { recordId } = await searchParams;
    const { projectId } = await params;

    if( typeof recordId !== "string" ) redirect( `/project/${projectId}/dashboard` );

    const supabase = await createClient();

    const [ record, project, nextAction, user, schedule, openRecord ]: [ OnAirRecord, Project, Awaited<ReturnType<typeof loadNextActionSummary>>, Awaited<ReturnType<typeof requireUser>>, ScheduleView | null, { status: string } | null ] = await Promise.all( [
        getRecord( Number(recordId), projectId ),
        getProject( projectId ),
        loadNextActionSummary( supabase, projectId ),
        requireUser( supabase ),
        // the page still works when the schedule can't be read
        loadScheduleView( supabase, projectId ).catch( e => { console.error( "[schedule] task_complete", e instanceof Error ? e.message : e ); return null; } ),
        supabase.from( "records" ).select( "status" ).eq( "project_id", projectId ).in( "status", [ "active", "paused", "reviewing" ] ).limit( 1 ).maybeSingle()
            .then( ( { data } ) => data as { status: string } | null ),
    ] );

    const todayRemaining = schedule ? entriesForDay( schedule.entries, schedule.todayKey ).filter( isPending ) : [];
    const busyReason = openRecord?.status === "reviewing" ? "未提出のレポートを先に書いてください。" : openRecord ? "作業中のタスクがあります。" : null;

    // a 単発タスク has no node: its snapshot holds the name
    const spontaneousName = record.node_id ? null : asSpontaneous( record.spontaneous )?.task_name ?? null;

    const breakdown = asRewardBreakdown( record.reward_breakdown );

    // XP was awarded at completion. First visit: animate before -> after. Revisit: show the result.
    const firstView = !record.reward_redeemed;
    const character = project.roster.find( row => row.id === breakdown?.characterId ) ?? project.activeCharacter;
    const initTotalXp = breakdown ? ( firstView ? breakdown.before.totalXp : breakdown.after.totalXp ) : Number( character.growth_xp );
    // after - before also covers loot bonus XP (duplicate recipes)
    const xpGained = breakdown && firstView ? breakdown.after.totalXp - breakdown.before.totalXp : 0;

    const loot = asTaskLoot( record.loot );
    const inventory = loot?.mailbox.length ? await loadInventoryView( supabase, projectId, user.id ).catch( () => null ) : null;

    const phase = record.phase_id ? await loadProjectPhase(supabase, projectId, record.phase_id) : null;
    const time = getMsFormatted( record.duration );
    const timer = summarizeStoredTimer( record.timer );

    return (
        <PageShell size="xl">
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">

                <div className="flex min-w-0 flex-col gap-3">
                    <TaskCompleteCharacter
                        record={record}
                        character={character}
                        initTotalXp={initTotalXp}
                        xpGained={xpGained}/>
                    <p className="text-center">お疲れさん! <b>{record.nodes?.task_name ?? spontaneousName}</b>を{ timer ? "集中" : "" }{time.hours}:{time.minutes}:{time.seconds}で終わらせました！ </p>
                    <div className="grid w-full grid-cols-3 gap-2">

                        <Link href={`/project/${projectId}/dashboard`}>
                            <Button className="w-full border border-black/20 cursor-pointer" variant="secondary"> ダッシュボードへ </Button>
                        </Link>

                        <Link href={phaseHref(projectId, "journey", phase?.id)}>
                            <Button className="w-full border border-black/20 cursor-pointer" variant="secondary"> ジャーニーで見る </Button>
                        </Link>

                        <Link href={`/project/${projectId}/character`}>
                            <Button className="w-full cursor-pointer"> キャラクターへ </Button>
                        </Link>

                    </div>
                    {phase?.status === "active" && phase.review_ready_at && !phase.review_dismissed_at && project.status === "active" && <PhaseReviewPrompt projectId={projectId} phaseId={phase.id}/>}
                    { NEXT_ACTION_ENABLED && <NextActionPrompt
                        projectId={projectId}
                        autoOpen={ firstView && nextAction.scheduleGate.allowed }
                        candidateCount={nextAction.candidateCount}
                        saved={nextAction.saved}
                        todayKey={nextAction.todayKey}/> }
                    { schedule && <RemainingSchedule projectId={projectId} entries={todayRemaining} overdueCount={ overdueEntries( schedule.entries ).length } busyReason={busyReason}/> }
                    <div className="rounded-2xl border bg-card p-3">
                        <p className="mb-2 text-sm font-semibold">作業の記録</p>
                        <TimerSummaryView summary={timer} showPauseReasons/>
                    </div>
                </div>

                {/* rewards first: they are what this page is about */}
                <div className="flex min-w-0 flex-col gap-4">
                    <TaskCompleteRewards projectId={projectId} recordId={record.id} loot={loot} view={inventory} autoOpen={firstView}/>
                    {
                        breakdown
                            ? <TaskRewardBreakdownCard breakdown={breakdown} collapsible/>
                            : <p className="text-sm text-muted-foreground"> この記録は旧方式で計算されました（固定 { record.xp_change ?? 0 } XP）。 </p>
                    }
                </div>

            </div>
        </PageShell>
    )
}

export default ProjectTaskCompletePage
