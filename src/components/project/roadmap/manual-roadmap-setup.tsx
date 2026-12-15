"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createInitialRoadmap } from "@/app/project/[projectId]/(ready)/roadmap/serverActions";
import { buildDiscussionPrompt } from "@/lib/phases/relevance/discussion";
import { PASS } from "@/lib/phases/relevance/config";
import { initialPhaseDraftsSchema, phaseHref } from "@/lib/phases/roadmap";
import type { PhaseDraft } from "@/lib/phases/types";
import { EMPTY_PHASE_DRAFT, PhaseFields } from "./phase-fields";
import { PhaseCountPicker } from "./phase-count-picker";
import { usePhaseAssistant } from "./phase-assistant";
import { ScoreCard } from "./score-card";
import { useDraftScoring } from "./use-draft-scoring";

/** Manual roadmap setup (1-3 phases). The AI scores the drafts first; only drafts at 70 or more can be saved. */
export function ManualRoadmapSetup({ projectId, version }: { projectId: string; version: number }) {
    const router = useRouter();
    const ask = usePhaseAssistant();
    const scoring = useDraftScoring(projectId);
    const request = useRef<{ key: string; id: string } | null>(null);
    const [open, setOpen] = useState(false);
    const [count, setCount] = useState(1);
    const [phases, setPhases] = useState<PhaseDraft[]>(Array.from({ length: 3 }, () => ({ ...EMPTY_PHASE_DRAFT })));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const parsed = initialPhaseDraftsSchema.safeParse(phases.slice(0, count));
    const entries = parsed.success ? parsed.data.map((draft, index) => ({ op: `initial:${index}`, draft })) : [];
    const scored = parsed.success ? scoring.current(entries) : null;
    const allPass = Boolean(scored?.items.every(item => item.passed && item.token));

    async function save() {
        if (!parsed.success || !scored || !allPass) return;
        const key = JSON.stringify({ version, entries });
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
        setBusy(true);
        setError("");
        try {
            const result = await createInitialRoadmap({ projectId, version, requestId: request.current.id, phases: parsed.data, approvals: scored.items.map(item => item.token) });
            if (!result.ok) { setError(result.message); return; }
            router.replace(phaseHref(projectId, "roadmap"));
        } catch {
            setError("通信エラーが発生しました。もう一度お試しください。");
        } finally {
            setBusy(false);
        }
    }

    function discuss() {
        if (!scored || !parsed.success) return;
        ask({ projectId, context: { page: "roadmap_counselling", phase_count: count },
            text: buildDiscussionPrompt("setup", scored.items.map((item, index) => ({ draft: parsed.data[index], score: item.score, advice: item.advice, issues: item.issues }))) }, { drawer: false });
        setOpen(false);
    }

    return (
        <>
            <Button variant="outline" onClick={() => setOpen(true)}>手動で作成</Button>
            <Dialog open={open} onOpenChange={next => { if (!busy && !scoring.busy) setOpen(next); }}>
                <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>手動でロードマップを作る</DialogTitle>
                        <DialogDescription>1〜3つのフェーズを書いてAIに確認してもらいます。{PASS}点以上で作成できます。</DialogDescription>
                    </DialogHeader>
                    <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void save(); }}>
                        <PhaseCountPicker count={count} onChange={setCount} name="initial-phase-count"/>
                        {phases.slice(0, count).map((phase, index) => (
                            <section key={index} className="grid gap-3 rounded-lg border p-3">
                                <h3 className="text-sm font-semibold">フェーズ{index + 1}</h3>
                                <PhaseFields value={phase} disabled={busy || scoring.busy} onChange={next => setPhases(items => items.map((item, i) => i === index ? next : item))}/>
                                {scored && scored.items[index] && <ScoreCard score={scored.items[index]}/>}
                            </section>
                        ))}
                        {(error || scoring.error) && <p role="alert" className="text-sm text-destructive">{error || scoring.error}</p>}
                        {scoring.remaining !== null && <p className="text-xs text-muted-foreground">今日のAI確認の残り：{scoring.remaining}回</p>}
                        <div className="flex flex-wrap gap-2">
                            {!scored && <Button type="button" disabled={!parsed.success || scoring.busy || scoring.remaining === 0} onClick={() => void scoring.score(entries)}>{scoring.busy ? "確認中…" : "AIで確認する"}</Button>}
                            {scored && allPass && <Button type="submit" disabled={busy}>{busy ? "作成中…" : "この内容で最初のフェーズを始める"}</Button>}
                            {scored && !allPass && <Button type="button" onClick={discuss}>相談ページで改善する</Button>}
                            {scored && <Button type="button" variant="outline" disabled={scoring.remaining === 0} onClick={() => scoring.reset()}>内容を直す</Button>}
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
