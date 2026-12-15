"use client";

import { Button } from "@/components/ui/button";
import { dismissPhaseReview } from "@/app/project/[projectId]/(ready)/roadmap/review/serverActions";
import Link from "next/link";
import { useState } from "react";

export function PhaseReviewPrompt({ projectId, phaseId }: { projectId: string; phaseId: string }) {
    const [dismissed, setDismissed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    if (dismissed) return null;
    return (
        <section className="grid gap-2 rounded-xl border bg-card p-3">
            <p className="text-sm font-medium">フェーズの行動タスクがすべて完了しました。</p>
            <div className="flex flex-wrap gap-2">
                <Button size="sm" nativeButton={false} render={<Link href={`/project/${projectId}/roadmap/review`}/>}>振り返りを始める</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                    setBusy(true);
                    try {
                        const result = await dismissPhaseReview({ projectId, phaseId });
                        if (result.ok) setDismissed(true);
                        else setError(result.message);
                    } catch {
                        setError("通信エラーが発生しました。もう一度お試しください。");
                    } finally {
                        setBusy(false);
                    }
                }}>あとで</Button>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </section>
    );
}
