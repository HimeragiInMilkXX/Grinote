"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activateNextPhase, applyManualRoadmapChange } from "@/app/project/[projectId]/roadmap/serverActions";
import { phaseDraftSchema, phaseHref } from "@/lib/phases/roadmap";
import type { PhaseDraft, ProjectPhase, RoadmapOperation } from "@/lib/phases/types";
import { EMPTY_PHASE_DRAFT, PhaseFields } from "./phase-fields";
import { PhaseSummary } from "./phase-summary";
import { PhaseStatusBadge } from "./phase-status";
import { usePhaseAssistant } from "./phase-assistant";

type DialogState = { kind: "add" } | { kind: "edit" | "skip" | "delete"; phase: ProjectPhase };

export function RoadmapBoard({ projectId, phases, viewedId, version, editable }: {
    projectId: string;
    phases: ProjectPhase[];
    viewedId: string | undefined;
    version: number;
    editable: boolean;
}) {
    const router = useRouter();
    const ask = usePhaseAssistant();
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
        setDialog(next);
    }

    async function apply(operation: RoadmapOperation) {
        if (busy) return;
        const key = JSON.stringify({ version, operation });
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
        setError("");
        setNotice("");
        setBusy(true);
        try {
            const result = await applyManualRoadmapChange({ projectId, version, requestId: request.current.id, operation });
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

    function submitDialog() {
        if (!dialog) return;
        if (dialog.kind === "delete" || dialog.kind === "skip") {
            void apply({ kind: dialog.kind, phaseId: dialog.phase.id });
            return;
        }
        const parsed = phaseDraftSchema.safeParse(draft);
        if (!parsed.success) {
            setError("フェーズ名と到達目標を入力してください。");
            return;
        }
        void apply(dialog.kind === "add"
            ? { kind: "add", draft: parsed.data }
            : { kind: "edit", phaseId: dialog.phase.id, draft: parsed.data });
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
                        <CardTitle className="wrap-anywhere">{phase.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        <p className="whitespace-pre-wrap wrap-anywhere text-sm"><span className="font-medium">到達目標　</span>{phase.objective}</p>
                        {phase.description && <p className="whitespace-pre-wrap wrap-anywhere text-sm text-muted-foreground">{phase.description}</p>}
                        {phase.completion_criteria && <p className="whitespace-pre-wrap wrap-anywhere text-sm"><span className="font-medium">完了の目安　</span>{phase.completion_criteria}</p>}
                        {(phase.status === "active" || phase.status === "completed") && (
                            <div className="flex flex-wrap gap-2">
                                <Button size="sm" variant="outline" nativeButton={false} render={<Link href={phaseHref(projectId, "tree", phase.id)}/>}>ツリーを見る</Button>
                                <Button size="sm" variant="outline" nativeButton={false} render={<Link href={phaseHref(projectId, "journey", phase.id)}/>}>ジャーニーを見る</Button>
                                {editable && phase.status === "active" && selected && <Button size="sm" variant="outline" onClick={() => ask({ projectId, context: { page: "roadmap", viewed_phase_id: phase.id }, text: "進行中のフェーズの到達目標を確認して、既存のツリーに追加できる具体的なタスクを提案してください。" })}>AIとツリーを作る</Button>}
                            </div>
                        )}
                        {selected && phase.status === "completed" && <PhaseSummary projectId={projectId} phase={phase}/>}
                        {editable && phase.status === "active" && <Button className="justify-self-start" size="sm" variant="outline" nativeButton={false} render={<Link href={`/project/${projectId}/roadmap/review`}/>}>振り返りを始める</Button>}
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
                {editable && <Button variant="outline" disabled={busy} onClick={() => openDialog({ kind: "add" })}><Plus/>フェーズを追加</Button>}
            </div>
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
                        {!confirming && <PhaseFields value={draft} onChange={setDraft} disabled={busy}/>}
                        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                        <DialogFooter>
                            <Button type="button" variant="outline" disabled={busy} onClick={() => setDialog(null)}>キャンセル</Button>
                            <Button type="submit" disabled={busy} variant={dialog?.kind === "delete" ? "destructive" : "default"}>{busy ? "更新中…" : action}</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </section>
    );
}
