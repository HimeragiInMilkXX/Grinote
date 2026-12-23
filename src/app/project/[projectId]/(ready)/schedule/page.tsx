import PageShell from "@/components/layout/page-shell";
import ScheduleScreen from "@/components/project/schedule/schedule-screen";
import { describeScheduleError } from "@/lib/schedule/errors";
import { loadScheduleView, scheduleWeeksOf } from "@/lib/schedule/data";
import { createClient } from "@/utils/supabase/server";
import { PhaseSetupLink } from "@/components/project/roadmap/phase-view";
import { fetchGraph } from "../tree/serverActions";

const ProjectSchedulePage = async ( { params }: PageProps<"/project/[projectId]/schedule"> ) => {

    const { projectId } = await params;
    const supabase = await createClient();

    let view;
    let loadError: string | null = null;

    try {
        view = await loadScheduleView( supabase, projectId );
    } catch( e ) {
        console.error( "[schedule] page", e instanceof Error ? e.message : e );
        loadError = describeScheduleError( e );
    }

    if( !loadError && !view ) return <PageShell size="md"><PhaseSetupLink projectId={projectId}/></PageShell>;

    if( !view ) return (
        <PageShell size="md">
            <h1 className="text-xl font-semibold">スケジュール</h1>
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground"> { loadError } </p>
        </PageShell>
    );

    // the goal tree of the same phase, shown read-only beside the week
    const { nodes, edges } = await fetchGraph( projectId );

    return <ScheduleScreen initialView={view} { ...scheduleWeeksOf( view ) } nodes={nodes} edges={edges}/>;

};

export default ProjectSchedulePage;
