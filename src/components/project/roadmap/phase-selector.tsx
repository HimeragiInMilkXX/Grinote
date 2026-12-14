"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHasUnsavedChanges } from "@/hooks/use-has-unsaved-changes";
import { phaseStatusLabel, resolveViewedPhase, type PhaseOption } from "@/lib/phases/roadmap";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function PhaseSelector({ projectId, phases }: { projectId: string; phases: PhaseOption[] }) {
    const path = usePathname();
    const router = useRouter();
    const query = useSearchParams();
    const dirty = useHasUnsavedChanges(projectId);
    const base = `/project/${projectId}`;
    if (!["tree", "journey", "roadmap"].some(page => path === `${base}/${page}`)) return null;
    const phase = resolveViewedPhase(phases, query.getAll("phase").length === 1 ? query.get("phase") : undefined);
    if (!phase) return null;
    const cumulative = path === `${base}/journey` && query.getAll("scope").length === 1 && query.get("scope") === "project";

    return (
        <div className="absolute top-3 left-1/2 z-20 -translate-x-1/2">
            <Select value={cumulative ? null : phase.id} onValueChange={id => {
                if (!id || (id === phase.id && !cumulative) || (dirty && !window.confirm("保存されていない変更を破棄しますか？"))) return;
                const next = new URLSearchParams(query.toString());
                next.set("phase", id);
                if (cumulative) next.delete("scope");
                router.push(`${path}?${next}`);
            }}>
                <SelectTrigger aria-label="表示するフェーズ" className="max-w-[min(55vw,24rem)] rounded-full bg-background">
                    <SelectValue><span className="truncate">{cumulative ? "フェーズを選ぶ" : `フェーズ${phase.position}：${phase.title}`}</span></SelectValue>
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false} className="max-w-[80vw]">
                    {phases.map(option => (
                        <SelectItem key={option.id} value={option.id}>
                            <span className="truncate">フェーズ{option.position}：{option.title}（{phaseStatusLabel(option)}）</span>
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}
