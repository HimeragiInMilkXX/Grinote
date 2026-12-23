import PageShell from "@/components/layout/page-shell";
import JourneyEntryDetail from "@/components/project/journey/journey-entry-detail";
import JourneyScreen, { type JourneyTile } from "@/components/project/journey/journey-screen";
import { formatDate, formatDateTime, formatMinutes } from "@/components/project/journey/format";
import { PhaseSummary } from "@/components/project/roadmap/phase-summary";
import { PhaseContext } from "@/components/project/roadmap/phase-context";
import { PhaseSetupLink, phaseViewNotice } from "@/components/project/roadmap/phase-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { toJourneyCard } from "@/lib/journey/card";
import { requestedPhase } from "@/lib/phases/viewed";
import { phaseHref } from "@/lib/phases/roadmap";
import { NotebookPen } from "lucide-react";
import Link from "next/link";
import { getJourney } from "./serverActions";

export default async function ProjectJourneyPage({ params, searchParams }: PageProps<"/project/[projectId]/journey">) {
    const [{ projectId }, query] = await Promise.all([params, searchParams]);
    const { phase, cumulative, phaseTitles, stats, entries, pendingReportId, timeBonus } = await getJourney(projectId, await requestedPhase(projectId, query.phase), query.scope);
    if (!phase && !cumulative) return <PageShell size="md"><PhaseSetupLink projectId={projectId}/></PageShell>;
    const notice = !cumulative && phase ? phaseViewNotice(phase.status) : null;
    const phaseUrl = phaseHref(projectId, "journey", phase?.id);
    const projectUrl = `${phaseUrl}${phase ? "&" : "?"}scope=project`;
    const showEntries = cumulative || phase?.status === "active" || phase?.status === "completed";

    const cards = showEntries ? entries.map(entry => toJourneyCard(entry, {
        phaseTitle: entry.phaseId ? phaseTitles[entry.phaseId] : undefined, formatWhen: formatDateTime, formatMinutes,
    })) : [];
    const details = Object.fromEntries(showEntries ? entries.map(entry => [entry.recordId,
        <JourneyEntryDetail key={entry.recordId} entry={entry} projectId={projectId} phaseTitle={entry.phaseId ? phaseTitles[entry.phaseId] : undefined}/>]) : []);

    const tiles: JourneyTile[] = [
        { label: "総集中時間", value: formatMinutes(stats.totalWorkMs / 60000, "0分") },
        { label: "集中セッション", value: `${stats.totalSessions}回` },
        { label: "総休憩時間", value: formatMinutes(stats.totalBreakMs / 60000, "0分") },
        { label: "完了タスク", value: `${stats.completedTasks}件` },
        { label: "現在の連続", value: `${stats.currentStreak}日` },
        { label: "最高連続", value: `${stats.longestStreak}日` },
        { label: "開始日", value: formatDate(stats.startedAt) },
        ...(timeBonus ? [{ label: "時間ボーナス", value: `${timeBonus.value.toFixed(2)} / ${timeBonus.per}` }] : []),
    ];

    // Not in Figma yet (docs/ui-migration.md Q56, `Missing Design`): they keep working here until they are designed.
    const overviewExtra = (
        <div className="flex flex-col gap-3 text-sm">
            <PhaseContext page="journey" phaseId={cumulative ? undefined : phase?.id}/>
            {phase && (
                <nav aria-label="ジャーニーの表示範囲" className="flex flex-wrap gap-2">
                    <Link href={phaseUrl} scroll={false} aria-current={!cumulative ? "page" : undefined}
                        className={buttonVariants({ size: "sm", variant: cumulative ? "outline" : "secondary" })}>選択中のフェーズ</Link>
                    <Link href={projectUrl} scroll={false} aria-current={cumulative ? "page" : undefined}
                        className={buttonVariants({ size: "sm", variant: cumulative ? "secondary" : "outline" })}>プロジェクト全体</Link>
                </nav>
            )}
            <p className="text-xs text-white/70">{cumulative ? "プロジェクト全体" : phase?.title}</p>
            {notice && <p className="font-medium">{notice}</p>}
            {!cumulative && phase?.status === "completed" && <PhaseSummary key={phase.id} projectId={projectId} phase={phase}/>}
            {pendingReportId !== null && (
                <Alert>
                    <NotebookPen/>
                    <AlertTitle> 未提出のレポートがあります </AlertTitle>
                    <AlertDescription className="flex flex-col items-start gap-2">
                        <span> 振り返りを確定すると、ジャーニーに記録されて経験値を受け取れます。 </span>
                        <Link href={`/project/${projectId}/task_report?recordId=${pendingReportId}`}><Button size="sm"> レポートを書く </Button></Link>
                    </AlertDescription>
                </Alert>
            )}
        </div>
    );

    return <JourneyScreen cards={cards} details={details} tiles={tiles} overviewExtra={overviewExtra}/>;
}
