import Link from "next/link";
import { Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PhaseSetupLink } from "@/components/project/roadmap/phase-view";
import { PhaseStatusBadge } from "@/components/project/roadmap/phase-status";
import { phaseReadiness } from "@/lib/phases/readiness-rules";
import { phaseHref } from "@/lib/phases/roadmap";
import type { ProjectPhase } from "@/lib/phases/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

export default async function ProjectDashboardPhase({ supabase, projectId, phases }: {
    supabase: SupabaseClient;
    projectId: string;
    phases: ProjectPhase[];
}) {
    if (phases.length === 0) return <PhaseSetupLink projectId={projectId}/>;
    const active = phases.find(phase => phase.status === "active");
    const next = phases.find(phase => phase.status === "upcoming");
    const completed = phases.filter(phase => phase.status === "completed").length;
    const progress = active ? await supabase.from("nodes")
        .select("isAction, isRoot, isCompleted, isLoop, repetitions_required, repetitions_completed")
        .eq("project_id", projectId).eq("phase_id", active.id).eq("isAction", true).eq("isRoot", false) : null;
    if (progress?.error) throw new Error(progress.error.message);
    const { done, total } = phaseReadiness(progress?.data ?? []);

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><Route className="size-4" aria-hidden/>フェーズの進捗</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
                {active ? (
                    <>
                        <div className="flex flex-wrap items-center gap-2"><strong className="wrap-anywhere">{stripTrailingPeriods(active.title)}</strong><PhaseStatusBadge phase={active}/></div>
                        <p className="whitespace-pre-wrap wrap-anywhere text-sm">{stripTrailingPeriods(active.objective)}</p>
                        <p className="text-sm text-muted-foreground">{total ? `完了したタスク ${done} / ${total}件` : "タスクはまだありません。"}</p>
                    </>
                ) : <p className="text-sm">現在進行中のフェーズはありません。</p>}
                {next && <p className="wrap-anywhere text-sm">次のフェーズ　{stripTrailingPeriods(next.title)}</p>}
                <p className="text-sm">完了したフェーズ　{completed}件</p>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" nativeButton={false} render={<Link href={phaseHref(projectId, "roadmap")}/>}>ロードマップを見る</Button>
                    {active?.review_ready_at && !active.review_dismissed_at && <Button size="sm" nativeButton={false} render={<Link href={`/project/${projectId}/roadmap/review`}/>}>振り返りを始める</Button>}
                </div>
            </CardContent>
        </Card>
    );
}
