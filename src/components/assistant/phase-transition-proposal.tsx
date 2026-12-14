"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { approvePhaseTransition } from "@/app/project/[projectId]/roadmap/review/serverActions";
import { phaseReviewLabel, phaseReviewOperations, type PhaseReviewChoice } from "@/lib/phases/review";
import { phaseHref } from "@/lib/phases/roadmap";

export function PhaseTransitionProposal({ projectId, phaseId, version, choice, reason, upcoming, onFinish }: {
    projectId: string;
    phaseId: string;
    version: number;
    choice: PhaseReviewChoice;
    reason: string;
    upcoming: Record<string, string>;
    onFinish: (accepted: boolean) => void;
}) {
    const router = useRouter();
    const request = useRef<string | null>(null);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const operations = phaseReviewOperations(choice);
    const label = phaseReviewLabel[choice.outcome];

    async function approve() {
        request.current ??= crypto.randomUUID();
        setPending(true);
        setError("");
        try {
            const result = await approvePhaseTransition({ projectId, phaseId, version, choice, requestId: request.current });
            if (!result.ok) { setError(result.message); return; }
            onFinish(true);
            router.push(choice.outcome === "extend" ? phaseHref(projectId, "tree", phaseId)
                : phaseHref(projectId, "roadmap", result.activePhaseId ?? phaseId));
        } catch {
            setError("通信エラーが発生しました。もう一度お試しください。");
        } finally {
            setPending(false);
        }
    }

    return (
        <Card className="mx-4 mb-3">
            <CardHeader><CardTitle>{label}</CardTitle></CardHeader>
            <CardContent className="grid gap-3 text-sm">
                <p className="whitespace-pre-wrap wrap-anywhere">{reason}</p>
                {operations.length > 0 && (
                    <ul className="grid gap-2">
                        {operations.map((operation, index) => (
                            <li key={index} className="rounded-lg border p-2">
                                {operation.kind === "add" || operation.kind === "edit" ? (
                                    <>
                                        <p className="font-medium">{operation.kind === "add" ? "追加" : `編集（${upcoming[operation.phaseId]}）`}　{operation.draft.title}</p>
                                        {Object.entries({
                                            "説明": operation.draft.description,
                                            "到達目標": operation.draft.objective,
                                            "完了の目安": operation.draft.completion_criteria,
                                        }).map(([name, value]) => value !== undefined && <p className="whitespace-pre-wrap wrap-anywhere" key={name}>{name}　{value || "（空欄）"}</p>)}
                                    </>
                                ) : <p>{operation.kind === "skip" ? "スキップ" : operation.kind === "delete" ? "削除" : operation.direction === -1 ? "上へ移動" : "下へ移動"}　{upcoming[operation.phaseId]}</p>}
                            </li>
                        ))}
                    </ul>
                )}
                {error && <p role="alert" className="text-destructive">{error}</p>}
                <div className="flex flex-wrap gap-2">
                    <Button disabled={pending} onClick={() => void approve()}>{pending ? "更新中…" : "承認する"}</Button>
                    <Button variant="outline" disabled={pending} onClick={() => onFinish(false)}>却下</Button>
                </div>
            </CardContent>
        </Card>
    );
}
