"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createInitialRoadmap } from "@/app/project/[projectId]/roadmap/serverActions";
import { initialPhaseDraftsSchema, phaseHref } from "@/lib/phases/roadmap";
import type { PhaseDraft } from "@/lib/phases/types";
import { EMPTY_PHASE_DRAFT, PhaseFields } from "./phase-fields";
import { PhaseCountPicker } from "./phase-count-picker";
import { usePhaseAssistant } from "./phase-assistant";

export function InitialRoadmapSetup({ projectId, version }: { projectId: string; version: number }) {
    const router = useRouter();
    const query = useSearchParams();
    const ask = usePhaseAssistant();
    const started = useRef(false);
    const request = useRef<{ key: string; id: string } | null>(null);
    const [count, setCount] = useState(1);
    const [manual, setManual] = useState(false);
    const [phases, setPhases] = useState<PhaseDraft[]>(Array.from({ length: 3 }, () => ({ ...EMPTY_PHASE_DRAFT })));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (query.get("setup") !== "1" || started.current) return;
        started.current = true;
        ask({
            projectId, context: { page: "roadmap" },
            text: "夢を叶えるための最初のロードマップを一緒に考えたいです。保存済みの夢を読んで、私の経験・使える時間や環境・最初に挑戦したいことを質問してください。フェーズ数（1〜3）も確認して、回答後に初期ロードマップを提案してください。",
        });
    }, [ask, projectId, query]);

    async function save() {
        const parsed = initialPhaseDraftsSchema.safeParse(phases.slice(0, count));
        if (!parsed.success) {
            setError("すべてのフェーズ名と到達目標を入力してください。");
            return;
        }
        const key = JSON.stringify({ version, phases: parsed.data });
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
        setBusy(true);
        setError("");
        try {
            const result = await createInitialRoadmap({ projectId, version, requestId: request.current.id, phases: parsed.data });
            if (!result.ok) {
                setError(result.message);
                return;
            }
            router.replace(phaseHref(projectId, "roadmap"));
        } catch {
            setError("通信エラーが発生しました。もう一度お試しください。");
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="grid gap-4 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">ロードマップを作りましょう</h2>
            <p className="text-sm text-muted-foreground">夢に向けて、まず1〜3つのフェーズを決めます。最初のフェーズを始めると、具体的なタスクを作れます。</p>
            <PhaseCountPicker count={count} onChange={setCount} name="initial-phase-count"/>
            <div className="flex flex-wrap gap-2">
                <Button onClick={() => ask({ projectId, context: { page: "roadmap", phase_count: count }, text: `夢を叶えるための最初のフェーズを${count}件考えたいです。経験や使える環境について確認してから、初期ロードマップを提案してください。` })}><Sparkles/>AIと夢を整理する</Button>
                <Button variant="outline" aria-expanded={manual} onClick={() => setManual(value => !value)}>手動で作成</Button>
            </div>
            {manual && (
                <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void save(); }}>
                    {phases.slice(0, count).map((phase, index) => (
                        <section key={index} className="grid gap-3 rounded-lg border p-3">
                            <h3 className="text-sm font-semibold">フェーズ{index + 1}</h3>
                            <PhaseFields value={phase} disabled={busy} onChange={next => setPhases(items => items.map((item, i) => i === index ? next : item))}/>
                        </section>
                    ))}
                    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                    <Button type="submit" className="justify-self-start" disabled={busy}>{busy ? "作成中…" : "この内容で最初のフェーズを始める"}</Button>
                </form>
            )}
        </section>
    );
}
