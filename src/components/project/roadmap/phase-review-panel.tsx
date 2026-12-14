"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { approvePhaseTransition, savePhaseReflection } from "@/app/project/[projectId]/roadmap/review/serverActions";
import { phaseHref } from "@/lib/phases/roadmap";
import { phaseReviewChoiceSchema, phaseReviewLabel, readPhaseReflection, reviewReflectionFields, type PhaseReviewChoice } from "@/lib/phases/review";
import type { ProjectPhase } from "@/lib/phases/types";
import { EMPTY_PHASE_DRAFT, PhaseFields } from "./phase-fields";
import { usePhaseAssistant } from "./phase-assistant";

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
    const [choice, setChoice] = useState<PhaseReviewChoice | null>(null);
    const [transitioning, setTransitioning] = useState(false);
    const [error, setError] = useState("");
    const saveRequest = useRef<{ key: string; id: string } | null>(null);
    const transitionRequest = useRef<{ key: string; id: string } | null>(null);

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
        if (!changed || requestState !== "idle" || choice) return;
        const handle = setTimeout(() => { void save(); }, 600);
        return () => clearTimeout(handle);
    });

    function preview() {
        const parsed = phaseReviewChoiceSchema.safeParse(outcome === "consolidate" ? { outcome, phase: draft }
            : outcome === "redirect" ? { outcome, operations: [
                ...upcoming.map(item => ({ kind: "skip", phaseId: item.id })),
                { kind: "add", draft },
            ] } : { outcome });
        if (!parsed.success) {
            setError("見直し後のフェーズ名と到達目標を入力してください。");
            return;
        }
        setError("");
        setChoice(parsed.data);
    }

    async function approve() {
        if (!choice) return;
        setTransitioning(true);
        setError("");
        try {
            const savedVersion = await save();
            if (savedVersion === null) return;
            const key = JSON.stringify({ savedVersion, choice });
            if (transitionRequest.current?.key !== key) transitionRequest.current = { key, id: crypto.randomUUID() };
            const result = await approvePhaseTransition({ projectId, phaseId: phase.id, choice, version: savedVersion, requestId: transitionRequest.current.id });
            if (!result.ok) { setError(result.message); return; }
            setChoice(null);
            router.push(choice.outcome === "extend"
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
            <h2 className="text-lg font-semibold wrap-anywhere">{phase.title}</h2>
            <p className="whitespace-pre-wrap text-sm wrap-anywhere">{phase.objective}</p>
            {reviewReflectionFields.map(({ key, label }) => (
                <label key={key} className="grid gap-1.5 text-sm font-medium">{label}
                    <Textarea maxLength={4000} value={reflection[key]} onChange={event => {
                        setReflection(value => ({ ...value, [key]: event.target.value }));
                        if (requestState === "error") setRequestState("idle");
                    }}/>
                </label>
            ))}
            <p role="status" className="text-sm text-muted-foreground">{requestState === "saving" ? "保存中…" : changed ? "未保存の変更があります。" : "振り返りの下書きを保存済みです。"}</p>
            {error && !choice && <p role="alert" className="text-sm text-destructive">{error}</p>}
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
            <Button className="justify-self-start" disabled={requestState === "saving"} variant="outline" onClick={preview}>選んだ内容を確認する</Button>
            <Dialog open={choice !== null} onOpenChange={open => { if (!open && !transitioning) setChoice(null); }}>
                <DialogContent showCloseButton={!transitioning}>
                    <DialogHeader>
                        <DialogTitle>{choice && phaseReviewLabel[choice.outcome]}</DialogTitle>
                        <DialogDescription>{choice?.outcome === "extend" ? "このフェーズで作業を続けます。" : "今のフェーズを完了し、振り返りとこれまでの記録を保存します。"}</DialogDescription>
                    </DialogHeader>
                    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                    <DialogFooter>
                        <Button variant="outline" disabled={transitioning} onClick={() => setChoice(null)}>キャンセル</Button>
                        <Button disabled={transitioning || requestState === "saving"} onClick={() => void approve()}>{transitioning ? "更新中…" : "承認する"}</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    );
}
