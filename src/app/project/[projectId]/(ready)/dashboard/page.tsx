import CarryOverDialog from '@/components/project/schedule/carry-over-dialog';
import ProjectDashboardNextAction from '@/components/project/dashboard/project-dashboard-next-action';
import ProjectDashboardView from '@/components/project/dashboard/project-dashboard-view';
import ProjectPausedView from '@/components/project/dashboard/project-paused-view';
import { dayCountsOf, loadScheduleView, type ScheduleView } from '@/lib/schedule/data';
import { entriesForDay, overdueEntries } from '@/lib/schedule/days';
import { isPending } from '@/lib/schedule/rules';
import { getProject } from '@/lib/projects';
import { loadNextActionSummary } from '@/lib/next-action/data';
import { NEXT_ACTION_ENABLED } from '@/lib/next-action/config';
import { OnAirRecord } from '@/types/records';
import { createClient, requireUser } from '@/utils/supabase/server';
import { loadInventorySummary } from '@/lib/inventory/data';
import { getActiveTask, getPendingReport } from '../onair/serverActions';
import { canStartSpontaneous } from '@/lib/spontaneous/gate';
import { buildLevelCurve, getLevelState } from '@/lib/character/level';
import { CHARACTER_LEVEL_CAP } from '@/lib/character/roster';
import { REWARD_DAY_TIMEZONE } from '@/lib/rewards/config';
import { addDaysToKey, dateKeyInZone, isoWeekdayOfKey } from '@/lib/rewards/streaks';
import { getWeekProgress } from './serverActions';

const ProjectPageDashboard = async ( { params }: PageProps<"/project/[projectId]/dashboard"> ) => {

    const { projectId } = await params;

    const project: Project = await getProject( projectId );

    // a paused, completed or archived project shows its own page instead of the dashboard
    if( project.status !== "active" ) return <ProjectPausedView projectId={projectId} name={project.name} status={project.status} version={project.roadmap_version}/>;

    const supabase = await createClient();
    const user = await requireUser( supabase );

    const todayKey = dateKeyInZone( new Date(), REWARD_DAY_TIMEZONE );
    const weekStartKey = addDaysToKey( todayKey, -( isoWeekdayOfKey( todayKey ) - 1 ) );

    const [ activeTask, pendingReport, nextAction, schedule, inventory, initialDays ]: [ OnAirRecord | null, { id: number } | null, Awaited<ReturnType<typeof loadNextActionSummary>>, ScheduleView | null, Awaited<ReturnType<typeof loadInventorySummary>>, Awaited<ReturnType<typeof getWeekProgress>> ] = await Promise.all( [
        getActiveTask( projectId ),
        getPendingReport( projectId ),
        loadNextActionSummary( supabase, projectId ),
        // the dashboard still works when the schedule can't be read (e.g. migration not applied)
        loadScheduleView( supabase, projectId ).catch( e => { console.error( "[schedule] dashboard", e instanceof Error ? e.message : e ); return null; } ),
        // never throws (null when the inventory can't be read)
        loadInventorySummary( supabase, projectId, user.id ),
        getWeekProgress( projectId, weekStartKey ),
    ] );

    const character = project.activeCharacter;
    const level = Number( character.level ) || 1;
    const xpProgress = level >= CHARACTER_LEVEL_CAP ? 1 : getLevelState( Number( character.growth_xp ) || 0, buildLevelCurve( character.characters?.growth_step ) ).progress;

    const todayAll = schedule ? entriesForDay( schedule.entries, schedule.todayKey, schedule.todayKey ) : [];
    const todayPending = todayAll.filter( isPending ).length;
    const blocked = !!activeTask || !!pendingReport;
    // 単発タスク: only when today's plan is done and no task or report is open
    const spontaneousOk = !!schedule && canStartSpontaneous( { todayPending, hasOpenRecord: blocked } );

    const counts = schedule ? dayCountsOf( schedule ) : {};
    const pendingByDay = Object.fromEntries( Object.entries( counts ).map( ( [ key, c ] ) => [ key, c.pending ] ) );

    return (
        <>
            <ProjectDashboardView
                project={project}
                activeTask={activeTask}
                characterName={character.characters?.name ?? ""}
                givenName={character.given_name}
                level={level}
                xpProgress={xpProgress}
                streak={inventory?.streak ?? null}
                dailyStreak={inventory?.dailyStreak ?? 0}
                todayKey={todayKey}
                startDayKey={dateKeyInZone( new Date( project.created_at ), REWARD_DAY_TIMEZONE )}
                initialDays={initialDays}
                pendingByDay={pendingByDay}
                todayEntries={ todayAll.filter( e => e.state === "open" || e.state === "done" ) }
                blocked={blocked}
                canStartSpontaneous={spontaneousOk}
                extra={ NEXT_ACTION_ENABLED ? <ProjectDashboardNextAction
                    projectId={projectId}
                    saved={nextAction.saved}
                    hasDraft={nextAction.hasDraft}
                    candidateCount={nextAction.candidateCount}
                    todayKey={nextAction.todayKey}
                    hasActiveTask={!!activeTask}
                    hasPendingReport={!!pendingReport}
                    scheduleGate={nextAction.scheduleGate}/> : null }
            />
            { schedule && <CarryOverDialog projectId={projectId} todayKey={schedule.todayKey} goalKey={schedule.goalKey} entries={ overdueEntries( schedule.entries ) }/> }
        </>
    )
}

export default ProjectPageDashboard
