"use client";

import { NO_AUTOFILL } from "@/lib/no-autofill"
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { applyAiRoadmapChange, createInitialRoadmap, scorePhaseDrafts } from "@/app/project/[projectId]/(ready)/roadmap/serverActions";
import { PhaseFields } from "@/components/project/roadmap/phase-fields";
import { ScoreCard } from "@/components/project/roadmap/score-card";
import { phaseHref, proposalEntries, type ProposalScoring, type RoadmapProposalDraft } from "@/lib/phases/roadmap";
import { RoadmapOperations } from "./roadmap-operations";

type ScoredPhase = Extract<ProposalScoring, { ok: true }>["items"][number];

const title = { initial: "初期ロードマップの提案", expansion: "追加フェーズの提案", modify: "ロードマップの見直し案" };

export function RoadmapProposal({ draft, onFinish, onRevise }: {
    draft: RoadmapProposalDraft;
    onFinish: (accepted: boolean) => void;
    onRevise: (text: string) => void;
}) {
    const router = useRouter();
    const initial = draft.mode === "initial";
    const [phases, setPhases] = useState(draft.phases);
    const [revision, setRevision] = useState("");
    const [busy, setBusy] = useState(false);
    // Scores of the entries the user edited, by entry index. Each is tied to the content it scored, so a later edit makes it stale.
    const [scored, setScored] = useState<Record<number, { key: string; item: ScoredPhase }>>({});
    const [remaining, setRemaining] = useState<number | null>(null);
    const [expired, setExpired] = useState(false);
    const [error, setError] = useState("");
    const request = useRef<{ key: string; id: string } | null>(null);

    // The AI's own text is approved by its token. Only an entry that differs from it is scored.
    const original = useMemo(() => proposalEntries(draft).map(entry => JSON.stringify(entry)), [draft]);
    const current: RoadmapProposalDraft = { ...draft, phases };
    const entries = proposalEntries(current);
    const keys = entries.map(entry => JSON.stringify(entry));
    const edited = keys.map((key, index) => key !== original[index]);
    const tokens = entries.map((_, index) => {
        if (!edited[index]) return draft.approvals[index] ?? null;
        const result = scored[index];
        return result?.key === keys[index] && result.item.passed ? result.item.token : null;
    });
    const approved = entries.length > 0 && tokens.every(Boolean);
    const pending = entries.flatMap((_, index) => edited[index] && scored[index]?.key !== keys[index] ? [index] : []);
    const failed = entries.flatMap((_, index) => edited[index] && scored[index]?.key === keys[index] && !scored[index].item.passed ? [index] : []);
    const labels = entries.map(entry => entry.draft.title ?? (draft.mode !== "initial" && entry.op.startsWith("edit:") ? draft.upcoming[entry.op.slice(5)] : "") ?? "");

    async function rescore() {
        if (!pending.length) return;
        setBusy(true);
        setError("");
        try {
            const result = await scorePhaseDrafts({ projectId: draft.projectId, items: pending.map(index => entries[index]) });
            if (!result.ok) { setError(result.message); return; }
            setScored(previous => ({ ...previous, ...Object.fromEntries(pending.map((index, position) => [index, { key: keys[index], item: result.items[position] }])) }));
            setRemaining(result.remaining);
        } catch {
            setError("通信エラーが発生しました。もう一度お試しください。");
        } finally {
            setBusy(false);
        }
    }

    async function approve() {
        if (!approved) return;
        const approvals = tokens as string[];
        const key = JSON.stringify(entries);
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
        const params = { projectId: draft.projectId, version: draft.version, requestId: request.current.id, phases, approvals };
        setBusy(true);
        setError("");
        try {
            const result = initial ? await createInitialRoadmap(params) : await applyAiRoadmapChange({
                ...params, mode: draft.mode, boundaryId: draft.boundaryId, operations: draft.operations,
            });
            if (!result.ok) {
                // Nothing was edited, so the AI token itself ran out (30 minutes): ask for a fresh proposal instead of scoring.
                if ("notApproved" in result && !edited.some(Boolean)) setExpired(true);
                else setError(result.message);
                return;
            }
            onFinish(true);
            router.replace(phaseHref(draft.projectId, "roadmap"));
        } catch {
            setError("通信エラーが発生しました。もう一度お試しください。");
        } finally {
            setBusy(false);
        }
    }

    return (
        <Card className="mx-4 mb-3">
            <CardHeader><CardTitle>{title[draft.mode]}{phases.length > 0 ? `（${phases.length}件）` : ""}</CardTitle></CardHeader>
            <CardContent>
                <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void approve(); }}>
                    {phases.map((phase, index) => (
                        <section key={index} className="grid gap-2 rounded-lg border p-3">
                            <h3 className="text-sm font-semibold">{initial ? `フェーズ${index + 1}` : `追加${index + 1}`}</h3>
                            <PhaseFields value={phase} disabled={busy} onChange={value => setPhases(items => items.map((item, i) => i === index ? value : item))}/>
                        </section>
                    ))}
                    {!initial && draft.operations.length > 0 && <RoadmapOperations operations={draft.operations} upcoming={draft.upcoming}/>}
                    <div className="grid gap-2">
                        {entries.map((_, index) => {
                            const result = edited[index] ? scored[index] : undefined;
                            return result?.key === keys[index] ? <ScoreCard key={index} title={labels[index]} score={result.item}/> : null;
                        })}
                        {pending.length > 0 && <p className="text-sm text-muted-foreground">内容を変更した部分は、もう一度AIで確認してください。</p>}
                        {failed.length > 0 && !pending.length && <p className="text-sm text-muted-foreground">70点未満のフェーズがあります。内容を直すか、下の「修正案を依頼」でAIと良くしましょう。</p>}
                        {remaining !== null && <p className="text-xs text-muted-foreground">今日のAI確認の残り：{remaining}回</p>}
                    </div>
                    {expired && (
                        <div role="alert" className="grid gap-2 text-sm">
                            <p className="text-destructive">提案の有効期限が切れました。</p>
                            <Button type="button" className="justify-self-start" variant="outline" disabled={busy}
                                onClick={() => onRevise("先ほどの提案の有効期限が切れました。同じ内容で、もう一度提案してください。")}>もう一度提案を依頼</Button>
                        </div>
                    )}
                    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                    <div className="flex flex-wrap gap-2">
                        <Button type="submit" disabled={busy || !approved}>{busy ? "更新中…" : initial ? "承認して最初のフェーズを始める" : "承認してロードマップに反映"}</Button>
                        {pending.length > 0 && <Button type="button" variant="outline" disabled={busy} onClick={() => void rescore()}>AIで確認する</Button>}
                        <Button type="button" variant="outline" disabled={busy} onClick={() => onFinish(false)}>却下</Button>
                    </div>
                    <label className="grid gap-1 text-sm">AIへの修正依頼
                        <input className="rounded-md border bg-background px-2 py-1" value={revision} onChange={event => setRevision(event.target.value)} {...NO_AUTOFILL}/>
                    </label>
                    <Button type="button" className="justify-self-start" variant="outline" disabled={busy || !revision.trim()}
                        onClick={() => onRevise(revision.trim())}>修正案を依頼</Button>
                </form>
            </CardContent>
        </Card>
    );
}
