import Link from "next/link";
import PageShell from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { PhaseContext } from "@/components/project/roadmap/phase-context";
import { getReviewExpansionScope, readPhaseExpansionState } from "@/lib/phases/expansion";
import { ReviewExpansionInvitation } from "@/components/project/roadmap/phase-expansion";
import { PhaseReviewPanel } from "@/components/project/roadmap/phase-review-panel";
import { loadRoadmap } from "@/lib/phases/data";
import { phaseHref } from "@/lib/phases/roadmap";
import { createClient } from "@/utils/supabase/server";

export default async function PhaseReviewPage({ params, searchParams }: PageProps<"/project/[projectId]/roadmap/review">) {
    const [{ projectId }, query] = await Promise.all([params, searchParams]);
    const roadmap = await loadRoadmap(await createClient(), projectId);
    const active = roadmap.phases.find(phase => phase.status === "active");
    const upcoming = roadmap.phases.filter(phase => phase.status === "upcoming");

    const expansion = active && getReviewExpansionScope(readPhaseExpansionState(roadmap.expansion_prompts, roadmap.phases), active.id);
    return (
        <PageShell size="md">
            <h1 className="text-xl font-semibold">フェーズを振り返る</h1>
            {active && roadmap.status === "active"
                ? <><PhaseContext page="phase_review" phaseId={active.id}/>
                    {expansion && <ReviewExpansionInvitation projectId={projectId} scope={expansion}/>}
                    <PhaseReviewPanel key={active.id} projectId={projectId} phase={active} upcoming={upcoming} completeRequested={query.outcome === "complete_project"} version={roadmap.roadmap_version}/></>
                : <p>振り返りを始められるフェーズはありません。</p>}
            <Button className="self-start" size="sm" variant="outline" nativeButton={false} render={<Link href={phaseHref(projectId, "roadmap")}/>}>ロードマップへ戻る</Button>
        </PageShell>
    );
}
