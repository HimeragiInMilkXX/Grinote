import PageShell from '@/components/layout/page-shell';
import CharacterTrainingDisplay from '@/components/project/character/training/character-training-display';
import { getProject } from '@/lib/projects';
import { loadCharacterCatalog } from '@/lib/character/roster-data';
import { loadInventoryView } from '@/lib/inventory/data';
import { createClient, requireUser } from '@/utils/supabase/server';

const ProjectPageCharacter = async ( { params }: PageProps<"/project/[projectId]/character"> ) => {

    const { projectId } = await params;

    const supabase = await createClient();
    const [ project, user ]: [ Project, Awaited<ReturnType<typeof requireUser>> ] = await Promise.all( [ getProject( projectId ), requireUser( supabase ) ] );
    const [ view, catalog, openRecord ] = await Promise.all( [
        loadInventoryView( supabase, projectId, user.id ),
        loadCharacterCatalog( supabase ),
        supabase.from("records").select("id").eq("project_id", projectId).eq("user_id", user.id)
            .in("status", ["active", "paused", "reviewing"]).limit(1),
    ] );
    if (openRecord.error) throw new Error(openRecord.error.message);

    return (
        <PageShell size="xl" className="gap-6">
            <CharacterTrainingDisplay project={project} initialView={view} catalog={catalog} hasOpenTask={Boolean(openRecord.data?.length)}/>
        </PageShell>
    )
}

export default ProjectPageCharacter
