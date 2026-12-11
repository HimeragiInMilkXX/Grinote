import { ReactFlowProvider } from "@xyflow/react";
import { OnAirRecord } from "@/types/records";
import { getActiveTask, getPendingReport } from "../onair/serverActions";
import FlowClient from "@/components/flow/flow-client";
import { fetchGraph, saveGraphToNodes } from "./serverActions";
import { loadNextActionSummary } from "@/lib/next-action/data";
import { planHighlights } from "@/lib/next-action/resolve";
import { loadTodayScheduleHighlights } from "@/lib/schedule/data";
import { createClient } from "@/utils/supabase/server";
import { loadSpontaneousGate } from "@/lib/spontaneous/data";

type Props = {

    searchParams: Promise<{ [ key: string ]: string | undefined }>;
    params: Promise<{ projectId: string }>

}

const ProjectPageTree = async ( { searchParams, params }: Props ) => {

    const query = await searchParams;

    let isInitialEditMode = query.isInitialEditMode == null ? true : ( query.isInitialEditMode === "true" );

    const { projectId } = await params;

    const supabase = await createClient();

    // the node of a finished task must stay as it is until its report is confirmed
    const [ activeTask, pendingReport, { nodes, edges }, nextAction, scheduleHighlights, spontaneousGate ] = await Promise.all( [
        getActiveTask( projectId ) as Promise<OnAirRecord | null>,
        getPendingReport( projectId ),
        fetchGraph( projectId ),
        loadNextActionSummary( supabase, projectId ),
        loadTodayScheduleHighlights( supabase, projectId ),
        loadSpontaneousGate( supabase, projectId ),
    ] );

    // a 単発タスク has no node: it doesn't lock the tree
    const nodeTaskOpen = !!activeTask?.node_id || !!pendingReport?.node_id;
    const spontaneousOpen: "running" | "report" | null = !nodeTaskOpen && activeTask ? "running" : !nodeTaskOpen && pendingReport ? "report" : null;

    if( nodeTaskOpen ) {

        isInitialEditMode = false;

    }


    return (
        <ReactFlowProvider>
            <FlowClient hasActiveTask={nodeTaskOpen} spontaneousOpen={spontaneousOpen} canStartSpontaneous={spontaneousGate.canStart} activeNodeId={activeTask?.node_id ?? pendingReport?.node_id ?? null} saveGraphToNodes={saveGraphToNodes} isInitialEditMode={isInitialEditMode} initialNodes={nodes} initialEdges={edges} project_id={projectId} nextActionHighlights={planHighlights( nextAction.saved )} scheduleHighlights={scheduleHighlights}/>
        </ReactFlowProvider>
    )
}

export default ProjectPageTree
