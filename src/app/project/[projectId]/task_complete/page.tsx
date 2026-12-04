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
import { createClient, requireUser } from "@/utils/supabase/server";
import TaskCompleteRewards from "@/components/project/task-complete/task-complete-rewards";
import { asTaskLoot } from "@/lib/inventory/loot";
import { loadInventoryView } from "@/lib/inventory/data";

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

    const breakdown = asRewardBreakdown( record.reward_breakdown );

    // XP was awarded at completion. First visit: animate before -> after. Revisit: show the result.
    const firstView = !record.reward_redeemed;
    const initTotalXp = breakdown ? ( firstView ? breakdown.before.totalXp : breakdown.after.totalXp ) : Number( project.character_xp );
    // after - before also covers loot bonus XP (duplicate recipes)
    const xpGained = breakdown && firstView ? breakdown.after.totalXp - breakdown.before.totalXp : 0;

    const loot = asTaskLoot( record.loot );
    const inventory = loot?.mailbox.length ? await loadInventoryView( supabase, projectId, user.id ).catch( () => null ) : null;

    const time = getMsFormatted( record.duration );
    const timer = summarizeStoredTimer( record.timer );

    return (
        <PageShell size="xl">
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">

                <div className="flex min-w-0 flex-col gap-3">
                    <TaskCompleteCharacter
                        record={record}
                        project={project}
                        initTotalXp={initTotalXp}
                        xpGained={xpGained}/>
                    <p className="text-center">お疲れさん! <b>{record.nodes?.task_name}</b>を{ timer ? "集中" : "" }{time.hours}:{time.minutes}:{time.seconds}で終わらせました！ </p>
                    <div className="grid w-full grid-cols-3 gap-2">

                        <Link href={`/project/${projectId}/dashboard`}>
                            <Button className="w-full border border-black/20 cursor-pointer" variant="secondary"> ダッシュボードへ </Button>
                        </Link>

                        <Link href={`/project/${projectId}/journey`}>
                            <Button className="w-full border border-black/20 cursor-pointer" variant="secondary"> ジャーニーで見る </Button>
                        </Link>

                        <Link href={`/project/${projectId}/character`}>
                            <Button className="w-full cursor-pointer"> キャラクターへ </Button>
                        </Link>

                    </div>
                    <NextActionPrompt
                        projectId={projectId}
                        autoOpen={ firstView && nextAction.scheduleGate.allowed }
                        candidateCount={nextAction.candidateCount}
                        saved={nextAction.saved}
                        todayKey={nextAction.todayKey}/>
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
