import { redirect } from "next/navigation";
import TaskReportFlow from "@/components/project/task-report/task-report-flow";
import type { RejectedViewData } from "@/components/project/spontaneous/spontaneous-rejected-screen";
import { getProject } from "@/lib/projects";
import { completionPercent, type WeekPhaseNode } from "@/lib/projects/week-progress";
import { createClient } from "@/utils/supabase/server";
import { getReport } from "./serverActions";

const ProjectTaskReportPage = async ( { searchParams, params }: PageProps<"/project/[projectId]/task_report"> ) => {

    const { recordId } = await searchParams;
    const { projectId } = await params;

    const id = typeof recordId === "string" ? Number( recordId ) : NaN;

    if( !Number.isInteger( id ) || id <= 0 ) redirect( `/project/${projectId}/dashboard` );

    const report = await getReport( id, projectId );

    // Load character + phase progress only for spontaneous tasks so a rejection can render the full-screen Figma view (`2228:7509`, Q137).
    let rejectedView: RejectedViewData | undefined;
    if( report.spontaneous ) {
        const supabase = await createClient();
        const [ project, recordRes ] = await Promise.all( [
            getProject( projectId ),
            supabase.from( "records" ).select( "phase_id" ).eq( "id", report.recordId ).eq( "project_id", projectId ).maybeSingle(),
        ] );

        let progressPercent: number | null = null;
        if( recordRes.data?.phase_id ) {
            const [ nodesRes, recordsRes ] = await Promise.all( [
                supabase.from( "nodes" ).select( "id, isLoop, repetitions_required" ).eq( "project_id", projectId ).eq( "phase_id", recordRes.data.phase_id ),
                supabase.from( "records" ).select( "node_id" ).eq( "project_id", projectId ).eq( "phase_id", recordRes.data.phase_id ).eq( "status", "completed" ),
            ] );
            if( !nodesRes.error && !recordsRes.error ) {
                progressPercent = completionPercent(
                    ( nodesRes.data ?? [] ) as WeekPhaseNode[],
                    ( recordsRes.data ?? [] ).map( r => r.node_id as string | null ),
                );
            }
        }

        const character = project.activeCharacter;
        rejectedView = {
            character,
            characterName: character.characters?.name ?? "",
            givenName: character.given_name,
            initTotalXp: Number( character.growth_xp ),
            progressPercent,
        };
    }

    return <TaskReportFlow report={report} rejectedView={rejectedView}/>;

};

export default ProjectTaskReportPage;
