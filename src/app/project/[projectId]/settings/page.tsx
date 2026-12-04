import PageShell from '@/components/layout/page-shell';
import ProjectSettingsPanel from '@/components/project/settings/project-settings-panel';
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

    return (
        <PageShell size="sm" className="gap-6">
            <ProjectSettingsPanel project={project} hasActiveTask={hasActiveTask}/>
            <ProjectDangerZone projectId={project.id} projectName={project.name} hasActiveTask={hasActiveTask}/>
        </PageShell>
    )
}

export default ProjectPageSettings
