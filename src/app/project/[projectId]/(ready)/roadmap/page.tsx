import { projectBlockedMessage } from "@/lib/phases/lifecycle";
import { Route } from "lucide-react";
import PageShell from "@/components/layout/page-shell";
import { PhaseContext } from "@/components/project/roadmap/phase-context";
import { RoadmapExpansionActions } from "@/components/project/roadmap/phase-expansion";
import { phaseAdditionEligible, readPhaseExpansionState } from "@/lib/phases/expansion";
import { RoadmapBoard } from "@/components/project/roadmap/roadmap-board";
import { loadRoadmap } from "@/lib/phases/data";
import { requestedPhase } from "@/lib/phases/viewed";
import { resolveViewedPhase } from "@/lib/phases/roadmap";
import { createClient } from "@/utils/supabase/server";

export default async function RoadmapPage({ params, searchParams }: PageProps<"/project/[projectId]/roadmap">) {
    const [{ projectId }, query] = await Promise.all([params, searchParams]);
    const roadmap = await loadRoadmap(await createClient(), projectId);
    const viewed = resolveViewedPhase(roadmap.phases, await requestedPhase(projectId, query.phase));
    const active = roadmap.phases.find(phase => phase.status === "active");
    const hasUpcoming = roadmap.phases.some(phase => phase.status === "upcoming");
    return (
        <PageShell size="md" className="pt-16">
            <PhaseContext page="roadmap" phaseId={viewed?.id}/>
            <header className="grid gap-2">
                <h1 className="flex items-center gap-2 text-xl font-semibold"><Route aria-hidden/>ロードマップ</h1>
                <div className="rounded-xl border bg-card p-4">
                    <h2 className="text-sm font-semibold">夢</h2>
                    <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{roadmap.final_goal}</p>
                </div>
            </header>
            {roadmap.status !== "active" && <p className="rounded-xl border bg-muted p-3 text-sm">{projectBlockedMessage[roadmap.status]}</p>}
            {roadmap.status === "active" && <RoadmapExpansionActions projectId={projectId}
                eligible={phaseAdditionEligible(roadmap.phases)} activePhaseId={active?.id} canModify={hasUpcoming}
                reactivated={!active && !hasUpcoming} state={readPhaseExpansionState(roadmap.expansion_prompts, roadmap.phases)}/>}
            <RoadmapBoard projectId={projectId} phases={roadmap.phases} viewedId={viewed?.id} version={roadmap.roadmap_version} editable={roadmap.status === "active"} canAdd={phaseAdditionEligible(roadmap.phases)}/>
        </PageShell>
    );
}
