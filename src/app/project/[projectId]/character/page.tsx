import CharacterTrainingDisplay from '@/components/project/character/training/character-training-display';
import { getProject } from '@/lib/projects';
import { loadInventoryView } from '@/lib/inventory/data';
import { createClient, requireUser } from '@/utils/supabase/server';

const ProjectPageCharacter = async ( { params }: PageProps<"/project/[projectId]/character"> ) => {

    const { projectId } = await params;

    const project: Project = await getProject( projectId );

    const supabase = await createClient();
    const user = await requireUser( supabase );
    const view = await loadInventoryView( supabase, projectId, user.id );

    return (
        <div className='flex gap-3 flex-col'>
            <CharacterTrainingDisplay project={project} initialView={view}/>
        </div>
    )
}

export default ProjectPageCharacter
