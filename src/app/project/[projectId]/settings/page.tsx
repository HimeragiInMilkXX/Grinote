import PageShell from '@/components/layout/page-shell';
import ProjectSettingsPanel from '@/components/project/settings/project-settings-panel';
import { ProjectLifecyclePanel } from '@/components/project/settings/project-lifecycle-panel';
import { loadPhaseOptions } from '@/lib/phases/data';
import { createClient } from '@/utils/supabase/server';
import ProjectDangerZone from '@/components/project/settings/project-danger-zone';
import { getProject } from '@/lib/projects';
import { getActiveTask, getPendingReport } from '../onair/serverActions';

const ProjectPageSettings = async ( { params }: PageProps<"/project/[projectId]/settings"> ) => {

    const { projectId } = await params;

    const [ project, activeTask, pendingReport ]: [ Project, Awaited<ReturnType<typeof getActiveTask>>, Awaited<ReturnType<typeof getPendingReport>> ] = await Promise.all( [
        getProject( projectId ),
        getActiveTask( projectId ),
        getPendingReport( projectId ),
    ] );

    // a finished task whose report is pending still counts as running
    const hasActiveTask = activeTask != null || pendingReport != null;

    const supabase = await createClient();
    const [phases, evidenceQueue] = await Promise.all([
        loadPhaseOptions(supabase, projectId),
        supabase.rpc("pending_reset_evidence", { p_project_id: projectId }),
    ]);
    return (
        <PageShell size="sm" className="gap-6">
            <ProjectLifecyclePanel project={project} hasActiveTask={hasActiveTask} hasActivePhase={phases.some(phase => phase.status === "active")}/>
            <ProjectSettingsPanel project={project} hasActiveTask={hasActiveTask}/>
            <ProjectDangerZone projectId={project.id} projectName={project.name} hasActiveTask={hasActiveTask} phases={phases}
                resetReady={!evidenceQueue.error}
                cleanupPending={Boolean(evidenceQueue?.data?.length)}/>
        </PageShell>
    )
}

export default ProjectPageSettings
