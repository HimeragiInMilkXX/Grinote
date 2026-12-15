import { ReactFlowProvider } from "@xyflow/react";
import FlowClient from "@/components/flow/flow-client";
import PageShell from "@/components/layout/page-shell";
import { PhaseContext } from "@/components/project/roadmap/phase-context";
import { PhaseSetupLink, phaseViewNotice } from "@/components/project/roadmap/phase-view";
import { requestedPhase } from "@/lib/phases/viewed";
import { loadViewedPhase } from "@/lib/phases/data";
import { loadNextActionSummary } from "@/lib/next-action/data";
import { planHighlights } from "@/lib/next-action/resolve";
import { loadTodayScheduleHighlights } from "@/lib/schedule/data";
import { loadSpontaneousGate } from "@/lib/spontaneous/data";
import { getProject } from "@/lib/projects";
import { createClient } from "@/utils/supabase/server";
import { getActiveTask, getPendingReport } from "../onair/serverActions";
import { fetchGraph, saveGraphToNodes } from "./serverActions";

export default async function ProjectPageTree({ searchParams, params }: PageProps<"/project/[projectId]/tree">) {
    const [{ projectId }, query, supabase] = await Promise.all([params, searchParams, createClient()]);
    const [phase, project] = await Promise.all([loadViewedPhase(supabase, projectId, await requestedPhase(projectId, query.phase)), getProject(projectId)]);
    if (!phase) return <PageShell size="md"><PhaseSetupLink projectId={projectId}/></PageShell>;

    const title = `ツリー — ${phase.title}`;
    const notice = phaseViewNotice(phase.status);
    const historical = phase.status === "completed";
    if (phase.status === "upcoming" || phase.status === "skipped") {
        return (
            <PageShell size="md" className="pt-16">
                <PhaseContext page="tree" phaseId={phase.id}/>
                <h1 className="text-xl font-semibold">{title}</h1>
                <p className="text-sm text-muted-foreground">{notice}</p>
                <p className="whitespace-pre-wrap">{phase.objective}</p>
            </PageShell>
        );
    }

    const readOnly = historical || project.status !== "active";
    const [{ nodes, edges }, activeTask, pendingReport, nextAction, scheduleHighlights, spontaneousGate] = await Promise.all([
        fetchGraph(projectId, phase.id),
        readOnly ? null : getActiveTask(projectId),
        readOnly ? null : getPendingReport(projectId),
        readOnly ? null : loadNextActionSummary(supabase, projectId),
        readOnly ? undefined : loadTodayScheduleHighlights(supabase, projectId),
        readOnly ? null : loadSpontaneousGate(supabase, projectId),
    ]);
    const nodeTaskOpen = !!activeTask?.node_id || !!pendingReport?.node_id;
    const spontaneousOpen = !nodeTaskOpen && activeTask ? "running" : !nodeTaskOpen && pendingReport ? "report" : null;

    return (
        <>
            <PhaseContext page="tree" phaseId={phase.id}/>
            <div className="pointer-events-none absolute top-14 left-1/2 z-10 flex max-w-[55vw] -translate-x-1/2 flex-col items-center gap-1 text-center">
                <h1 className="truncate rounded-full bg-background/90 px-3 py-1 text-sm font-semibold max-w-full">{title}</h1>
                {readOnly && <p className="rounded-md border bg-background px-3 py-1 text-xs">{notice ?? "閲覧のみ"}</p>}
            </div>
            <ReactFlowProvider key={phase.id}>
                <FlowClient phaseId={phase.id} readOnly={readOnly} hasActiveTask={nodeTaskOpen}
                    spontaneousOpen={spontaneousOpen} canStartSpontaneous={spontaneousGate?.canStart}
                    activeNodeId={activeTask?.node_id ?? pendingReport?.node_id ?? null}
                    saveGraphToNodes={saveGraphToNodes}
                    isInitialEditMode={!readOnly && !nodeTaskOpen && (query.isInitialEditMode == null || query.isInitialEditMode === "true")}
                    initialNodes={nodes} initialEdges={edges} project_id={projectId}
                    nextActionHighlights={nextAction ? planHighlights(nextAction.saved) : undefined} scheduleHighlights={scheduleHighlights}/>
            </ReactFlowProvider>
        </>
    );
}
