"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activateNextPhase, applyManualRoadmapChange } from "@/app/project/[projectId]/(ready)/roadmap/serverActions";
import { buildDiscussionPrompt } from "@/lib/phases/relevance/discussion";
import { DISCUSS, PASS } from "@/lib/phases/relevance/config";
import { phaseDraftSchema, phaseHref } from "@/lib/phases/roadmap";
import type { PhaseDraft, ProjectPhase, RoadmapOperation } from "@/lib/phases/types";
import { EMPTY_PHASE_DRAFT, PhaseFields } from "./phase-fields";
import { PhaseSummary } from "./phase-summary";
import { PhaseStatusBadge } from "./phase-status";
import { usePhaseAssistant } from "./phase-assistant";
import { ScoreCard } from "./score-card";
import { useDraftScoring } from "./use-draft-scoring";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

type DialogState = { kind: "add" } | { kind: "edit" | "skip" | "delete"; phase: ProjectPhase };

export function RoadmapBoard({ projectId, phases, viewedId, version, editable, canAdd }: {
    projectId: string;
    phases: ProjectPhase[];
    viewedId: string | undefined;
    version: number;
    editable: boolean;
    /** at least one phase is completed */
    canAdd: boolean;
}) {
    const router = useRouter();
    const ask = usePhaseAssistant();
    const scoring = useDraftScoring(projectId);
    const query = useSearchParams();
    const [dialog, setDialog] = useState<DialogState | null>(null);
    const [draft, setDraft] = useState(EMPTY_PHASE_DRAFT);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const request = useRef<{ key: string; id: string } | null>(null);
    const restoreFocus = useRef<HTMLElement | null>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const upcoming = phases.filter(phase => phase.status === "upcoming");
    const nextToActivate = editable && !phases.some(phase => phase.status === "active") ? upcoming[0] : undefined;
    const history = phases.filter(phase => phase.status === "completed" || phase.status === "skipped");
    const working = phases.filter(phase => phase.status === "active" || phase.status === "upcoming");

    function openDialog(next: DialogState) {
        restoreFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setError("");
        setNotice("");
        setDraft(next.kind === "edit" && "phase" in next ? next.phase : EMPTY_PHASE_DRAFT);
        scoring.reset();
        setDialog(next);
    }

    async function apply(operation: RoadmapOperation, approval?: string) {
        if (busy) return;
        const key = JSON.stringify({ version, operation, approval });
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
        setError("");
        setNotice("");
        setBusy(true);
        try {
            const result = await applyManualRoadmapChange({ projectId, version, requestId: request.current.id, operation, approval });
            if (!result.ok) {
                setError(result.message);
                if ("conflict" in result && result.conflict) {
                    setDialog(null);
                    router.refresh();
                }
                return;
            }
            request.current = null;
            setDialog(null);
            setNotice("ロードマップを更新しました。");
            if (operation.kind === "delete" && query.get("phase") === operation.phaseId) {
                router.replace(phaseHref(projectId, "roadmap"));
            }
        } catch {
            setError("通信エラーが発生しました。もう一度お試しください。");
        } finally {
            setBusy(false);
        }
    }

    const scoringDialog = dialog?.kind === "add" || dialog?.kind === "edit";
    const parsedDraft = phaseDraftSchema.safeParse(draft);
    const dialogOp = dialog?.kind === "add" ? "add" : dialog?.kind === "edit" ? `edit:${dialog.phase.id}` : null;
    const entries = dialogOp && parsedDraft.success ? [{ op: dialogOp, draft: parsedDraft.data }] : [];
    const scored = scoringDialog && parsedDraft.success ? scoring.current(entries) : null;
    const passed = Boolean(scored?.items[0]?.passed && scored.items[0].token);

    function submitDialog() {
        if (!dialog) return;
        if (dialog.kind === "delete" || dialog.kind === "skip") {
            void apply({ kind: dialog.kind, phaseId: dialog.phase.id });
            return;
        }
        if (!scored || !dialogOp) return;
        const approval = scored.items[0]?.token;
        if (!approval || !parsedDraft.success) return;
        void apply(dialog.kind === "add"
            ? { kind: "add", draft: parsedDraft.data }
            : { kind: "edit", phaseId: dialog.phase.id, draft: parsedDraft.data }, approval);
    }

    async function checkWithAi() {
        if (!parsedDraft.success) {
            setError("フェーズ名と到達目標を入力してください。");
            return;
        }
        setError("");
        await scoring.score(entries);
    }

    function discuss() {
        if (!scored || !dialog || dialog.kind === "delete" || dialog.kind === "skip" || !parsedDraft.success) return;
        const phaseId = dialog.kind === "edit" ? dialog.phase.id : undefined;
        ask({ projectId, context: { page: "roadmap_counselling" },
            text: buildDiscussionPrompt(dialog.kind, [{ draft: parsedDraft.data, score: scored.items[0].score, advice: scored.items[0].advice, issues: scored.items[0].issues }], phaseId) }, { drawer: false });
        setDialog(null);
        router.push(`/project/${projectId}/roadmap-counselling?mode=${dialog.kind}`);
    }

    function card(phase: ProjectPhase) {
        const selected = phase.id === viewedId;
        const index = upcoming.findIndex(item => item.id === phase.id);
        return (
            <li key={phase.id} id={`phase-${phase.id}`}>
                <Card className={selected ? "border-primary ring-1 ring-primary/20" : undefined}>
                    <CardHeader>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-muted-foreground">フェーズ{phase.position}</span>
                            <PhaseStatusBadge phase={phase}/>
                            {selected && <span className="text-xs font-medium">表示中</span>}
                        </div>
                        <CardTitle className="wrap-anywhere">{stripTrailingPeriods(phase.title)}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        <p className="whitespace-pre-wrap wrap-anywhere text-sm"><span className="font-medium">到達目標　</span>{stripTrailingPeriods(phase.objective)}</p>
                        {phase.description && <p className="whitespace-pre-wrap wrap-anywhere text-sm text-muted-foreground">{stripTrailingPeriods(phase.description)}</p>}
                        {phase.completion_criteria && <p className="whitespace-pre-wrap wrap-anywhere text-sm"><span className="font-medium">完了の目安　</span>{stripTrailingPeriods(phase.completion_criteria)}</p>}
                        {(phase.status === "active" || phase.status === "completed") && (
                            <div className="flex flex-wrap gap-2">
                                <Button size="sm" variant="outline" nativeButton={false} render={<Link href={phaseHref(projectId, "tree", phase.id)}/>}>ツリーを見る</Button>
                                <Button size="sm" variant="outline" nativeButton={false} render={<Link href={phaseHref(projectId, "journey", phase.id)}/>}>ジャーニーを見る</Button>
                                {editable && phase.status === "active" && selected && <Button size="sm" variant="outline" onClick={() => ask({ projectId, context: { page: "roadmap", viewed_phase_id: phase.id }, text: "進行中のフェーズの到達目標を確認して、既存のツリーに追加できる具体的なタスクを提案してください。" })}>AIとツリーを作る</Button>}
                            </div>
                        )}
                        {selected && phase.status === "completed" && <PhaseSummary projectId={projectId} phase={phase}/>}
                        {editable && phase.status === "active" && <Button className="justify-self-start" size="sm" variant="outline" nativeButton={false} render={<Link href={`/project/${projectId}/roadmap/review`}/>}>振り返りを始める</Button>}
                        {editable && phase.status === "skipped" && <Button className="justify-self-start" size="sm" variant="outline" disabled={busy} onClick={() => void apply({ kind: "restore", phaseId: phase.id })}>スキップを取り消す</Button>}
                        {editable && index >= 0 && (
                            <div className="flex flex-wrap gap-2">
                                <Button size="sm" variant="outline" disabled={busy} onClick={() => openDialog({ kind: "edit", phase })}>編集</Button>
                                <Button size="icon-sm" variant="outline" aria-label={`${phase.title}を上に移動`} disabled={busy || index === 0} onClick={() => void apply({ kind: "move", phaseId: phase.id, direction: -1 })}><ArrowUp/></Button>
                                <Button size="icon-sm" variant="outline" aria-label={`${phase.title}を下に移動`} disabled={busy || index === upcoming.length - 1} onClick={() => void apply({ kind: "move", phaseId: phase.id, direction: 1 })}><ArrowDown/></Button>
                                <Button size="sm" variant="ghost" disabled={busy} onClick={() => openDialog({ kind: "skip", phase })}>スキップ</Button>
                                <Button size="sm" variant="ghost" disabled={busy} onClick={() => openDialog({ kind: "delete", phase })}>削除</Button>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </li>
        );
    }

    const confirming = dialog?.kind === "delete" || dialog?.kind === "skip";
    const action = dialog?.kind === "delete" ? "削除" : dialog?.kind === "skip" ? "スキップ" : "保存";

    return (
        <section className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 ref={heading} tabIndex={-1} className="font-semibold">フェーズ</h2>
                {editable && <Button variant="outline" disabled={busy || !canAdd} aria-describedby={canAdd ? undefined : "phase-add-reason"} onClick={() => openDialog({ kind: "add" })}><Plus/>フェーズを追加</Button>}
            </div>
            {editable && !canAdd && <p id="phase-add-reason" className="text-xs text-muted-foreground">フェーズを追加するには、先に1つ以上のフェーズを完了してください。</p>}
            {nextToActivate && <Button className="justify-self-start" disabled={busy} onClick={async () => {
                setBusy(true);
                setError("");
                const key = `activate:${version}`;
                if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
                try {
                    const result = await activateNextPhase({ projectId, version, requestId: request.current.id });
                    if (!result.ok) setError(result.message);
                    else { request.current = null; setNotice("次のフェーズを開始しました。"); router.replace(phaseHref(projectId, "roadmap", nextToActivate.id)); }
                } catch { setError("通信エラーが発生しました。もう一度お試しください。"); }
                finally { setBusy(false); }
            }}>「{nextToActivate.title}」を始める</Button>}
            <p role="status" className="sr-only">{notice}</p>
            {error && !dialog && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {working.length > 0 && <ol className="grid gap-3 border-l pl-3">{working.map(card)}</ol>}
            {history.length > 0 && (
                <details key={viewedId} open={history.some(phase => phase.id === viewedId) || undefined} className="rounded-xl border p-3">
                    <summary className="cursor-pointer text-sm font-medium">過去のフェーズ（{history.length}件）</summary>
                    <ol className="mt-3 grid gap-3">{history.map(card)}</ol>
                </details>
            )}
            <Dialog open={dialog !== null} onOpenChange={open => { if (!open && !busy) setDialog(null); }}>
                <DialogContent className="sm:max-w-lg" showCloseButton={!busy} finalFocus={() => restoreFocus.current?.isConnected ? restoreFocus.current : heading.current}>
                    <DialogHeader>
                        <DialogTitle>{dialog?.kind === "add" ? "フェーズを追加" : dialog?.kind === "edit" ? "フェーズを編集" : `フェーズを${action}`}</DialogTitle>
                        {confirming && dialog && "phase" in dialog && <DialogDescription>「{dialog.phase.title}」を{action}しますか？</DialogDescription>}
                    </DialogHeader>
                    <form className="grid gap-4" onSubmit={event => { event.preventDefault(); submitDialog(); }}>
                        {!confirming && <PhaseFields value={draft} onChange={setDraft} disabled={busy || scoring.busy}/>}
                        {scored && <ScoreCard score={scored.items[0]}/>}
                        {scored && !passed && <p className="text-sm">{scored.items[0].score >= DISCUSS ? "合格には" + PASS + "点以上が必要です。相談ページでAIと内容を改善しましょう。" : "内容を書き直す必要があります。相談ページでAIと考え直しましょう。"}</p>}
                        {scoringDialog && scoring.remaining !== null && <p className="text-xs text-muted-foreground">今日のAI確認の残り：{scoring.remaining}回</p>}
                        {(error || scoring.error) && <p role="alert" className="text-sm text-destructive">{error || scoring.error}</p>}
                        <DialogFooter>
                            <Button type="button" variant="outline" disabled={busy || scoring.busy} onClick={() => setDialog(null)}>キャンセル</Button>
                            {scoringDialog ? (
                                <>
                                    {scored && <Button type="button" variant={passed ? "outline" : "default"} onClick={discuss}>相談ページで改善する</Button>}
                                    {!scored && <Button type="button" disabled={busy || scoring.busy || scoring.remaining === 0} onClick={() => void checkWithAi()}>{scoring.busy ? "確認中…" : "AIで確認する"}</Button>}
                                    {passed && <Button type="submit" disabled={busy}>{busy ? "更新中…" : dialog?.kind === "add" ? "追加する" : "保存する"}</Button>}
                                </>
                            ) : <Button type="submit" disabled={busy} variant={dialog?.kind === "delete" ? "destructive" : "default"}>{busy ? "更新中…" : action}</Button>}
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </section>
    );
}
