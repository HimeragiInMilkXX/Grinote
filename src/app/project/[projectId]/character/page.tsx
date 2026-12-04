import PageShell from '@/components/layout/page-shell';
import CharacterTrainingDisplay from '@/components/project/character/training/character-training-display';
import { getProject } from '@/lib/projects';
import { loadInventoryView } from '@/lib/inventory/data';
import { createClient, requireUser } from '@/utils/supabase/server';

const ProjectPageCharacter = async ( { params }: PageProps<"/project/[projectId]/character"> ) => {

    const { projectId } = await params;

    const supabase = await createClient();
    const [ project, user ]: [ Project, Awaited<ReturnType<typeof requireUser>> ] = await Promise.all( [ getProject( projectId ), requireUser( supabase ) ] );
    const view = await loadInventoryView( supabase, projectId, user.id );

    return (
        <PageShell size="xl">
            <CharacterTrainingDisplay project={project} initialView={view}/>
        </PageShell>
    )
}

export default ProjectPageCharacter
