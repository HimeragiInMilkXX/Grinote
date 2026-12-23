import SettingsScreen from '@/components/project/settings/settings-screen';
import { SETTINGS_TABS, type SettingsTab } from '@/components/project/settings/settings-tabs';
import { loadPhaseOptions } from '@/lib/phases/data';
import { loadStreakRecord } from '@/lib/projects/streak-record';
import { createClient, requireUser } from '@/utils/supabase/server';
import { getProject } from '@/lib/projects';
import { getActiveTask, getPendingReport } from '../onair/serverActions';

const ProjectPageSettings = async ( { params, searchParams }: PageProps<"/project/[projectId]/settings"> ) => {

    const [ { projectId }, query ] = await Promise.all( [ params, searchParams ] );

    const [ project, activeTask, pendingReport ]: [ Project, Awaited<ReturnType<typeof getActiveTask>>, Awaited<ReturnType<typeof getPendingReport>> ] = await Promise.all( [
        getProject( projectId ),
        getActiveTask( projectId ),
        getPendingReport( projectId ),
    ] );

    // a finished task whose report is pending still counts as running
    const hasActiveTask = activeTask != null || pendingReport != null;

    const supabase = await createClient();
    const user = await requireUser( supabase );

    const [ phases, evidenceQueue, streak ] = await Promise.all( [
        loadPhaseOptions( supabase, projectId ),
        supabase.rpc( "pending_reset_evidence", { p_project_id: projectId } ),
        loadStreakRecord( supabase, project, user.id ),
    ] );

    const requested = Array.isArray( query.tab ) ? query.tab[ 0 ] : query.tab;
    const initialTab: SettingsTab = SETTINGS_TABS.find( tab => tab === requested ) ?? "basic";

    return (
        <SettingsScreen
            project={project}
            hasActiveTask={hasActiveTask}
            hasActivePhase={phases.some( phase => phase.status === "active" )}
            phases={phases}
            resetReady={!evidenceQueue.error}
            cleanupPending={Boolean( evidenceQueue?.data?.length )}
            streak={streak}
            initialTab={initialTab}
        />
    )
}

export default ProjectPageSettings
