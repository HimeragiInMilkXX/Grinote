"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { applyAiRoadmapChange, createInitialRoadmap } from "@/app/project/[projectId]/roadmap/serverActions";
import { PhaseFields } from "@/components/project/roadmap/phase-fields";
import { phaseHref, type RoadmapProposalDraft } from "@/lib/phases/roadmap";
import { RoadmapOperations } from "./roadmap-operations";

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
    const [error, setError] = useState("");
    const request = useRef<{ key: string; id: string } | null>(null);

    async function approve() {
        const key = JSON.stringify(phases);
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
        const params = { projectId: draft.projectId, version: draft.version, requestId: request.current.id, phases };
        setBusy(true);
        setError("");
        try {
            const result = initial ? await createInitialRoadmap(params) : await applyAiRoadmapChange({
                ...params, mode: draft.mode, boundaryId: draft.boundaryId, operations: draft.operations,
            });
            if (!result.ok) { setError(result.message); return; }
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
                    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                    <div className="flex flex-wrap gap-2">
                        <Button type="submit" disabled={busy}>{busy ? "更新中…" : initial ? "承認して最初のフェーズを始める" : "承認してロードマップに反映"}</Button>
                        <Button type="button" variant="outline" disabled={busy} onClick={() => onFinish(false)}>却下</Button>
                    </div>
                    <label className="grid gap-1 text-sm">AIへの修正依頼
                        <input className="rounded-md border bg-background px-2 py-1" value={revision} onChange={event => setRevision(event.target.value)}/>
                    </label>
                    <Button type="button" className="justify-self-start" variant="outline" disabled={busy || !revision.trim()}
                        onClick={() => onRevise(revision.trim())}>修正案を依頼</Button>
                </form>
            </CardContent>
        </Card>
    );
}
