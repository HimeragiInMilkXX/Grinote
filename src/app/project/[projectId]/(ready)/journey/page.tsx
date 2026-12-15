import PageShell from "@/components/layout/page-shell";
import JourneyStatsCard from "@/components/project/journey/journey-stats";
import JourneyTimeline from "@/components/project/journey/journey-timeline";
import { PhaseSummary } from "@/components/project/roadmap/phase-summary";
import { PhaseContext } from "@/components/project/roadmap/phase-context";
import { PhaseSetupLink, phaseViewNotice } from "@/components/project/roadmap/phase-view";
import { buttonVariants } from "@/components/ui/button";
import { requestedPhase } from "@/lib/phases/viewed";
import { phaseHref } from "@/lib/phases/roadmap";
import { BookOpenText } from "lucide-react";
import Link from "next/link";
import { getJourney } from "./serverActions";

export default async function ProjectJourneyPage({ params, searchParams }: PageProps<"/project/[projectId]/journey">) {
    const [{ projectId }, query] = await Promise.all([params, searchParams]);
    const { phase, cumulative, phaseTitles, stats, entries, pendingReportId, timeBonus } = await getJourney(projectId, await requestedPhase(projectId, query.phase), query.scope);
    if (!phase && !cumulative) return <PageShell size="md"><PhaseSetupLink projectId={projectId}/></PageShell>;
    const notice = !cumulative && phase ? phaseViewNotice(phase.status) : null;
    const phaseUrl = phaseHref(projectId, "journey", phase?.id);
    const projectUrl = `${phaseUrl}${phase ? "&" : "?"}scope=project`;
    return (
        <PageShell size="md" className="pt-16">
            <PhaseContext page="journey" phaseId={cumulative ? undefined : phase?.id}/>
            <header className="flex flex-col gap-1">
                <h1 className="flex items-center gap-2 break-words text-xl font-semibold"><BookOpenText className="size-6 shrink-0" aria-hidden/>ジャーニー — {cumulative ? "プロジェクト全体" : phase?.title}</h1>
                {notice && <p className="text-sm font-medium">{notice}</p>}
            </header>
            {phase && (
                <nav aria-label="ジャーニーの表示範囲" className="flex flex-wrap gap-2">
                    <Link href={phaseUrl} scroll={false} aria-current={!cumulative ? "page" : undefined}
                        className={buttonVariants({ size: "sm", variant: cumulative ? "outline" : "secondary" })}>選択中のフェーズ</Link>
                    <Link href={projectUrl} scroll={false} aria-current={cumulative ? "page" : undefined}
                        className={buttonVariants({ size: "sm", variant: cumulative ? "secondary" : "outline" })}>プロジェクト全体</Link>
                </nav>
            )}
            {!cumulative && phase?.status === "completed" && <PhaseSummary key={phase.id} projectId={projectId} phase={phase}/>}
            {(cumulative || phase?.status === "active" || phase?.status === "completed") && (
                <>
                    <JourneyStatsCard stats={stats} timeBonus={timeBonus}/>
                    <JourneyTimeline key={cumulative ? "project" : phase?.id} projectId={projectId} entries={entries}
                        pendingReportId={pendingReportId} phaseTitles={phaseTitles}/>
                </>
            )}
        </PageShell>
    );
}
