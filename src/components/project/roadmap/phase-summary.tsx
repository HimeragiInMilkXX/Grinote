"use client";

import { useState } from "react";
import { retryPhaseSummary } from "@/app/project/[projectId]/(ready)/roadmap/review/serverActions";
import { Button } from "@/components/ui/button";
import { phaseReviewLabel, phaseSummarySchema, readPhaseReflection, reviewReflectionFields } from "@/lib/phases/review";
import type { ProjectPhase } from "@/lib/phases/types";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

const labels = {
    recorded_facts: "記録から確認できること",
    user_reported: "本人の振り返り",
    ai_interpretation: "AIの見立て",
    recommendations: "次に試せること",
} as const;

export function PhaseSummary({ projectId, phase }: { projectId: string; phase: ProjectPhase }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    if (phase.status !== "completed") return null;
    const summary = phaseSummarySchema.safeParse(phase.summary);
    const reflection = readPhaseReflection(phase.reflection);
    const unfinished = phase.summary_status === "pending" || phase.summary_status === "failed";
    return (
        <section className="grid gap-3 rounded-xl border bg-card p-4 text-sm">
            <h2 className="font-semibold">フェーズの振り返り</h2>
            {phase.close_outcome && <p>{phaseReviewLabel[phase.close_outcome]}</p>}
            {reviewReflectionFields.filter(field => reflection[field.key]).map(field => (
                <div key={field.key}>
                    <p className="font-medium">{field.label}</p>
                    <p className="whitespace-pre-wrap wrap-anywhere">{stripTrailingPeriods(reflection[field.key])}</p>
                </div>
            ))}
            {summary.success && Object.entries(labels).map(([key, label]) => {
                const items = summary.data[key as keyof typeof labels];
                return items.length > 0 && <div key={key}><h3 className="font-medium">{label}</h3>
                    <ul className="list-disc pl-5">{items.map((item, index) => <li key={index}>{stripTrailingPeriods(item)}</li>)}</ul></div>;
            })}
            {unfinished && (
                <>
                    <p role="status">{phase.summary_status === "pending" ? "まとめの作成を待っています。" : "まとめを作成できませんでした。"}</p>
                    <Button size="sm" variant="outline" className="justify-self-start" disabled={busy} onClick={async () => {
                        setBusy(true);
                        setError("");
                        try {
                            const result = await retryPhaseSummary({ projectId, phaseId: phase.id });
                            if (!result.ok) setError(result.message);
                        } catch {
                            setError("通信エラーが発生しました。もう一度お試しください。");
                        } finally {
                            setBusy(false);
                        }
                    }}>{busy ? "作成中…" : phase.summary_status === "pending" ? "まとめを作成" : "まとめを再作成"}</Button>
                    {error && <p role="alert" className="text-destructive">{error}</p>}
                </>
            )}
        </section>
    );
}
