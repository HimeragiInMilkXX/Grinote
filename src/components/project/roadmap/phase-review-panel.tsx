"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { approvePhaseTransition, judgePhaseTransition, savePhaseReflection } from "@/app/project/[projectId]/(ready)/roadmap/review/serverActions";
import { phaseHref } from "@/lib/phases/roadmap";
import { phaseReviewChoiceSchema, phaseReviewLabel, readPhaseReflection, reviewReflectionFields, type PhaseReviewChoice } from "@/lib/phases/review";
import type { ProjectPhase } from "@/lib/phases/types";
import type { PhaseJudgement } from "@/lib/phases/transition-judge/schema";
import { JUDGE_CAP } from "@/lib/phases/relevance/config";
import { EMPTY_PHASE_DRAFT, PhaseFields } from "./phase-fields";
import { usePhaseAssistant } from "./phase-assistant";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

export function PhaseReviewPanel({ projectId, phase, upcoming, completeRequested, version: initialVersion }: {
    projectId: string;
    phase: ProjectPhase;
    upcoming: ProjectPhase[];
    version: number;
    completeRequested?: boolean;
}) {
    const router = useRouter();
    const ask = usePhaseAssistant();
    const [reflection, setReflection] = useState(() => readPhaseReflection(phase.reflection));
    const [saved, setSaved] = useState(() => JSON.stringify(readPhaseReflection(phase.reflection)));
    const [requestState, setRequestState] = useState<"idle" | "saving" | "error">("idle");
    const [version, setVersion] = useState(initialVersion);
    const [outcome, setOutcome] = useState<PhaseReviewChoice["outcome"]>(completeRequested ? "complete_project" : "extend");
    const [draft, setDraft] = useState(EMPTY_PHASE_DRAFT);
    const [verdict, setVerdict] = useState<{ key: string; choice: PhaseReviewChoice; judgement: PhaseJudgement; approval: string | null; version: number } | null>(null);
    const [runsLeft, setRunsLeft] = useState<number | null>(null);
    const [judging, setJudging] = useState(false);
    const [transitioning, setTransitioning] = useState(false);
    const [error, setError] = useState("");
    const saveRequest = useRef<{ key: string; id: string } | null>(null);
    const transitionRequest = useRef<{ key: string; id: string } | null>(null);
    const judgeRequest = useRef<{ key: string; id: string } | null>(null);

    const changed = JSON.stringify(reflection) !== saved;
    const needsPhase = outcome === "consolidate" || outcome === "redirect";

    async function save() {
        if (!changed) return version;
        if (requestState === "saving") return null;
        const key = JSON.stringify(reflection);
        if (saveRequest.current?.key !== key) saveRequest.current = { key, id: crypto.randomUUID() };
        setRequestState("saving");
        setError("");
        try {
            const result = await savePhaseReflection({ projectId, phaseId: phase.id, reflection, version, requestId: saveRequest.current.id });
            if (!result.ok) {
                setError(result.message);
                setRequestState("error");
                return null;
            }
            setSaved(key);
            setVersion(result.version);
            setRequestState("idle");
            return result.version;
        } catch {
            setError("通信エラーが発生しました。振り返りをもう一度保存してください。");
            setRequestState("error");
            return null;
        }
    }

    useEffect(() => {
        if (!changed || requestState !== "idle" || judging || transitioning) return;
        const handle = setTimeout(() => { void save(); }, 600);
        return () => clearTimeout(handle);
    });

    function currentChoice(): PhaseReviewChoice | null {
        const parsed = phaseReviewChoiceSchema.safeParse(outcome === "consolidate" ? { outcome, phase: draft }
            : outcome === "redirect" ? { outcome, operations: [
                ...upcoming.map(item => ({ kind: "skip", phaseId: item.id })),
                { kind: "add", draft },
            ] } : { outcome });
        return parsed.success ? parsed.data : null;
    }

    const choice = currentChoice();
    const stateKey = JSON.stringify({ reflection, choice });
    // a verdict only counts for exactly what was judged
    const valid = verdict && verdict.key === stateKey ? verdict : null;

    async function judge() {
        if (!choice) {
            setError("見直し後のフェーズ名と到達目標を入力してください。");
            return;
        }
        setError("");
        setJudging(true);
        try {
            const key = JSON.stringify({ version, reflection, choice });
            if (judgeRequest.current?.key !== key) judgeRequest.current = { key, id: crypto.randomUUID() };
            const result = await judgePhaseTransition({ projectId, phaseId: phase.id, version, requestId: judgeRequest.current.id, reflection, choice });
            if ("remaining" in result && typeof result.remaining === "number") setRunsLeft(result.remaining);
            if ("version" in result && typeof result.version === "number") { setVersion(result.version); setSaved(JSON.stringify(reflection)); }
            if (!result.ok) { setError(result.message); return; }
            setVerdict({ key: stateKey, choice, judgement: result.judgement, approval: result.approval, version: result.version });
        } catch {
            setError("通信エラーが発生しました。もう一度お試しください。");
        } finally {
            setJudging(false);
        }
    }

    async function approve() {
        if (!valid || !valid.approval) return;
        setTransitioning(true);
        setError("");
        try {
            const key = JSON.stringify({ version: valid.version, choice: valid.choice });
            if (transitionRequest.current?.key !== key) transitionRequest.current = { key, id: crypto.randomUUID() };
            const result = await approvePhaseTransition({ projectId, phaseId: phase.id, choice: valid.choice, version: valid.version, requestId: transitionRequest.current.id, approval: valid.approval });
            if (!result.ok) { setError(result.message); return; }
            setVerdict(null);
            router.push(valid.choice.outcome === "extend"
                ? phaseHref(projectId, "tree", phase.id)
                : phaseHref(projectId, "roadmap", result.activePhaseId ?? phase.id));
        } catch {
            setError("通信エラーが発生しました。もう一度お試しください。");
        } finally {
            setTransitioning(false);
        }
    }

    return (
        <section className="grid gap-4 rounded-xl border bg-card p-4">
            <h2 className="text-lg font-semibold wrap-anywhere">{stripTrailingPeriods(phase.title)}</h2>
            <p className="whitespace-pre-wrap text-sm wrap-anywhere">{stripTrailingPeriods(phase.objective)}</p>
            {reviewReflectionFields.map(({ key, label }) => (
                <label key={key} className="grid gap-1.5 text-sm font-medium">{label}
                    <Textarea maxLength={4000} value={reflection[key]} onChange={event => {
                        setReflection(value => ({ ...value, [key]: event.target.value }));
                        if (requestState === "error") setRequestState("idle");
                    }}/>
                </label>
            ))}
            <p role="status" className="text-sm text-muted-foreground">{requestState === "saving" ? "保存中…" : changed ? "未保存の変更があります。" : "振り返りの下書きを保存済みです。"}</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={!changed || requestState === "saving"} onClick={() => void save()}>下書きを保存</Button>
                <Button disabled={requestState === "saving"} onClick={async () => {
                    if (await save() === null) return;
                    ask({ projectId, context: { page: "phase_review", viewed_phase_id: phase.id },
                        text: "現在のフェーズの振り返りを手伝ってください。フェーズの振り返りと作業記録を読んで、次に進むか、延長するか、定着を挟むか、方向を見直すか、夢を達成したかを一緒に考え、提案してください。" });
                }}>AIと振り返る</Button>
            </div>
            <fieldset className="grid gap-2 border-t pt-4">
                <legend className="text-sm font-semibold">次の進め方を選ぶ</legend>
                {Object.entries(phaseReviewLabel).map(([value, label]) => (
                    <label key={value} className="flex items-center gap-2 text-sm">
                        <input type="radio" name="phase-outcome" checked={outcome === value} disabled={value === "advance" && !upcoming.length}
                            onChange={() => setOutcome(value as PhaseReviewChoice["outcome"])}/>
                        {label}
                    </label>
                ))}
                {!upcoming.length && <p className="text-sm text-muted-foreground">「次のフェーズに進む」には予定フェーズが必要です。</p>}
            </fieldset>
            {needsPhase && (
                <div className="grid gap-3 rounded-lg border p-3">
                    <h3 className="text-sm font-medium">次のフェーズ</h3>
                    {outcome === "redirect" && upcoming.length > 0 && <p className="text-sm">予定フェーズをスキップして方向を見直します。{upcoming.map(item => item.title).join("、")}</p>}
                    <PhaseFields value={draft} onChange={setDraft}/>
                </div>
            )}
            <div className="grid gap-2 border-t pt-4">
                <div className="flex flex-wrap items-center gap-2">
                    <Button disabled={requestState === "saving" || judging || transitioning || runsLeft === 0} onClick={() => void judge()}>{judging ? "判定中…" : valid ? "もう一度判定する" : "AIに判定してもらう"}</Button>
                    <span className="text-xs text-muted-foreground">{runsLeft === null ? `1日${JUDGE_CAP}回まで` : `今日の判定の残り：${runsLeft}回`}</span>
                </div>
                {valid && (
                    <div role="status" className={`grid gap-2 rounded-xl border p-3 text-sm ${valid.judgement.accepted ? "border-emerald-500/50" : "border-destructive/50"}`}>
                        <p className="font-semibold">{valid.judgement.accepted ? "AIの判定：この進め方で進められます" : "AIの判定：まだ進められません"}</p>
                        <p className="whitespace-pre-wrap wrap-anywhere">{stripTrailingPeriods(valid.judgement.reason)}</p>
                        {valid.judgement.missing.length > 0 && <div><p className="font-medium">足りないこと</p><ul className="list-disc pl-5">{valid.judgement.missing.map((item, index) => <li key={index} className="wrap-anywhere">{item}</li>)}</ul></div>}
                        {valid.judgement.suggestions.length > 0 && <div><p className="font-medium">できること</p><ul className="list-disc pl-5">{valid.judgement.suggestions.map((item, index) => <li key={index} className="wrap-anywhere">{item}</li>)}</ul></div>}
                        {valid.judgement.accepted
                            ? <Button className="justify-self-start" disabled={transitioning || requestState === "saving"} onClick={() => void approve()}>{transitioning ? "更新中…" : `承認して進む（${phaseReviewLabel[valid.choice.outcome]}）`}</Button>
                            : <p className="text-xs text-muted-foreground">振り返りや選択を直してから、「もう一度判定する」を押してください。</p>}
                    </div>
                )}
            </div>
        </section>
    );
}
