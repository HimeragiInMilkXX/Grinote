import PageShell from '@/components/layout/page-shell';
import ProjectDashboardProgressPanel from '@/components/project/dashboard/project-dashboard-progress-panel';
import ProjectDashboardJourneyLink from '@/components/project/dashboard/project-dashboard-journey-link';
import ProjectDashboardNextAction from '@/components/project/dashboard/project-dashboard-next-action';
import ProjectDashboardSchedule, { type DashboardScheduleDay } from '@/components/project/dashboard/project-dashboard-schedule';
import { dayCountsOf, loadScheduleView, type ScheduleView } from '@/lib/schedule/data';
import { entriesForDay, overdueEntries } from '@/lib/schedule/days';
import CarryOverDialog from '@/components/project/schedule/carry-over-dialog';
import { isPending } from '@/lib/schedule/rules';
import { getProject } from '@/lib/projects';
import { loadNextActionSummary } from '@/lib/next-action/data';
import { NEXT_ACTION_ENABLED } from '@/lib/next-action/config';
import { OnAirRecord } from '@/types/records';
import ProjectDashboardCharacter from '@/components/project/character/project-dashboard-character';
import { createClient, requireUser } from '@/utils/supabase/server';
import ProjectDashboardStreaks from '@/components/project/dashboard/project-dashboard-streaks';
import { loadInventorySummary } from '@/lib/inventory/data';
import { getActiveTask, getPendingReport } from '../onair/serverActions';
import { canStartSpontaneous } from '@/lib/spontaneous/gate';

/** How many later days with unfinished entries the dashboard card lists. */
import ProjectDashboardPhase from '@/components/project/dashboard/project-dashboard-phase';
import { projectBlockedMessage } from '@/lib/phases/lifecycle';
import { loadRoadmap } from '@/lib/phases/data';

const UPCOMING_DAYS = 2;

function upcomingDays( view: ScheduleView ): DashboardScheduleDay[] {

    const keys = [ ...new Set( view.entries.filter( e => e.state === "open" && e.dayKey > view.todayKey ).map( e => e.dayKey ) ) ].sort().slice( 0, UPCOMING_DAYS );

    return keys.map( key => ( { key, entries: entriesForDay( view.entries, key, view.todayKey ).filter( isPending ) } ) );

}

const ProjectPageDashboard = async ( { params }: PageProps<"/project/[projectId]/dashboard"> ) => {

    const { projectId } = await params;

    const project: Project = await getProject( projectId );

    const supabase = await createClient();
    const user = await requireUser( supabase );

    const [ activeTask, pendingReport, nextAction, schedule, inventory ]: [ OnAirRecord | null, { id: number } | null, Awaited<ReturnType<typeof loadNextActionSummary>>, ScheduleView | null, Awaited<ReturnType<typeof loadInventorySummary>> ] = await Promise.all( [
        getActiveTask( projectId ),
        getPendingReport( projectId ),
        loadNextActionSummary( supabase, projectId ),
        // the dashboard still works when the schedule can't be read (e.g. migration not applied)
        loadScheduleView( supabase, projectId ).catch( e => { console.error( "[schedule] dashboard", e instanceof Error ? e.message : e ); return null; } ),
        // never throws (null when the inventory can't be read)
        loadInventorySummary( supabase, projectId, user.id ),
    ] );

    const roadmap = await loadRoadmap(supabase, projectId);

    // 単発タスク: only when today's plan is done and no task or report is open
    const todayPending = schedule ? entriesForDay( schedule.entries, schedule.todayKey, schedule.todayKey ).filter( isPending ).length : null;
    const spontaneousOk = project.status === "active" && todayPending !== null && canStartSpontaneous( { todayPending, hasOpenRecord: !!activeTask || !!pendingReport } );

    return (
        <PageShell size="xl">
            {project.status !== "active" && <p className="rounded-xl border bg-muted p-3 text-sm">{projectBlockedMessage[project.status]}</p> }
            {/* xl: character | next action + schedule | streaks + week + journey. lg: the third column goes under the character */}
            <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)]">
            <ProjectDashboardCharacter activeTask={activeTask} project={project}/>
            <div className="flex min-w-0 flex-col gap-3">
                <ProjectDashboardPhase supabase={supabase} projectId={projectId} phases={roadmap.phases}/>
                { NEXT_ACTION_ENABLED && <ProjectDashboardNextAction
                    projectId={projectId}
                    saved={nextAction.saved}
                    hasDraft={nextAction.hasDraft}
                    candidateCount={nextAction.candidateCount}
                    todayKey={nextAction.todayKey}
                    hasActiveTask={!!activeTask}
                    hasPendingReport={!!pendingReport}
                    scheduleGate={nextAction.scheduleGate}/> }
                { project.status === "active" && schedule && (
                    <CarryOverDialog projectId={projectId} todayKey={schedule.todayKey} goalKey={schedule.goalKey} entries={ overdueEntries( schedule.entries ) }/>
                ) }
                { project.status === "active" && schedule && (
                    <ProjectDashboardSchedule
                        projectId={projectId}
                        todayKey={schedule.todayKey}
                        today={ entriesForDay( schedule.entries, schedule.todayKey, schedule.todayKey ).filter( isPending ) }
                        upcoming={ upcomingDays( schedule ) }
                        hasActiveTask={!!activeTask}
                        hasPendingReport={!!pendingReport}
                        canStartSpontaneous={spontaneousOk}/>
                ) }
            </div>
            <div className="flex min-w-0 flex-col gap-3 lg:col-start-1 xl:col-start-auto">
                { inventory && <ProjectDashboardStreaks projectId={projectId} streak={inventory.streak} dailyStreak={inventory.dailyStreak} unclaimed={inventory.unclaimed}/> }
                <ProjectDashboardProgressPanel project={project} scheduleCounts={ schedule ? dayCountsOf( schedule ) : {} }/>
                <ProjectDashboardJourneyLink projectId={projectId} pendingReportId={pendingReport?.id ?? null}/>
            </div>
            </div>
        </PageShell>
    )
}

export default ProjectPageDashboard
