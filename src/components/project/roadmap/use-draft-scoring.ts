"use client";

import { useEffect, useState } from "react";
import { phaseAiRunsLeft, scorePhaseDrafts } from "@/app/project/[projectId]/(ready)/roadmap/serverActions";
import type { ScoreEntry } from "@/lib/phases/roadmap";

type Scored = Awaited<ReturnType<typeof scorePhaseDrafts>> & { ok: true };

/** Scores drafts through the server action. A result only counts while the drafts are unchanged. */
export function useDraftScoring(projectId: string) {
    const [result, setResult] = useState<{ key: string; data: Scored } | null>(null);
    const [remaining, setRemaining] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        let alive = true;
        void phaseAiRunsLeft({ projectId }).then(runs => { if (alive) setRemaining(runs.score); }).catch(() => {});
        return () => { alive = false; };
    }, [projectId]);

    async function score(entries: ScoreEntry[]) {
        setBusy(true);
        setError("");
        try {
            const response = await scorePhaseDrafts({ projectId, items: entries });
            if ("remaining" in response && typeof response.remaining === "number") setRemaining(response.remaining);
            if (!response.ok) { setError(response.message); return null; }
            setResult({ key: JSON.stringify(entries), data: response });
            return response;
        } catch {
            setError("通信エラーが発生しました。もう一度お試しください。");
            return null;
        } finally {
            setBusy(false);
        }
    }

    const current = (entries: ScoreEntry[]) => result && result.key === JSON.stringify(entries) ? result.data : null;
    const reset = () => { setResult(null); setError(""); };

    return { score, current, remaining, busy, error, setError, reset };
}
