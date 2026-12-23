"use client";

import { confirmDiscard } from "@/components/miscellaneous/confirm-dialog";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHasUnsavedChanges } from "@/hooks/use-has-unsaved-changes";
import { groupPhases, phaseCookieName, phaseStatusLabel, resolveViewedPhase, type PhaseOption } from "@/lib/phases/roadmap";

function writePhaseCookie(projectId: string, phaseId: string | null) {
    const name = phaseCookieName(projectId);
    // a session cookie: the pages read it on the server, so changing pages keeps the selection
    document.cookie = phaseId ? `${name}=${encodeURIComponent(phaseId)}; path=/; SameSite=Lax` : `${name}=; path=/; max-age=0; SameSite=Lax`;
}

export function PhaseSelector({ projectId, phases, initialPhaseId }: { projectId: string; phases: PhaseOption[]; initialPhaseId?: string }) {
    const path = usePathname();
    const router = useRouter();
    const query = useSearchParams();
    const dirty = useHasUnsavedChanges(projectId);
    const [remembered, setRemembered] = useState<string | undefined>(initialPhaseId);
    const base = `/project/${projectId}`;
    if (!["tree", "journey", "roadmap"].some(page => path === `${base}/${page}`)) return null;
    const queried = query.getAll("phase");
    const requested = queried.length === 0 ? remembered : queried.length === 1 ? queried[0] : undefined;
    const phase = resolveViewedPhase(phases, requested);
    if (!phase) return null;
    const active = phases.find(option => option.status === "active");
    const cumulative = path === `${base}/journey` && query.getAll("scope").length === 1 && query.get("scope") === "project";
    const away = Boolean(active) && phase.id !== active?.id && !cumulative;

    function go(next: URLSearchParams) {
        const text = next.toString();
        router.push(text ? `${path}?${text}` : path);
    }

    return (
        <div className="absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
            <Select value={cumulative ? null : phase.id} onValueChange={async id => {
                if (!id || (id === phase.id && !cumulative) || (dirty && !(await confirmDiscard()))) return;
                writePhaseCookie(projectId, id);
                setRemembered(id);
                const next = new URLSearchParams(query.toString());
                next.set("phase", id);
                if (cumulative) next.delete("scope");
                go(next);
            }}>
                <SelectTrigger aria-label="表示するフェーズ" className="max-w-[min(55vw,24rem)] rounded-full border-transparent bg-panel text-white">
                    <SelectValue><span className="truncate">{cumulative ? "フェーズを選ぶ" : `フェーズ${phase.position}：${phase.title}`}</span></SelectValue>
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false} className="max-w-[80vw]">
                    {groupPhases(phases).map(group => (
                        <SelectGroup key={group.status}>
                            <SelectLabel>{group.label}</SelectLabel>
                            {group.phases.map(option => (
                                <SelectItem key={option.id} value={option.id} disabled={option.status === "upcoming"}>
                                    <span className="block min-w-0 truncate" title={`フェーズ${option.position}：${option.title}（${option.status === "upcoming" ? "選択できません" : phaseStatusLabel(option)}）`}>
                                        フェーズ{option.position}：{option.title}（{option.status === "upcoming" ? "選択できません" : phaseStatusLabel(option)}）
                                    </span>
                                </SelectItem>
                            ))}
                        </SelectGroup>
                    ))}
                </SelectContent>
            </Select>
            {away && (
                <Button size="sm" variant="outline" className="rounded-full" onClick={async () => {
                    if (dirty && !(await confirmDiscard())) return;
                    writePhaseCookie(projectId, null);
                    setRemembered(undefined);
                    const next = new URLSearchParams(query.toString());
                    next.delete("phase");
                    go(next);
                }}>現在のフェーズに戻る</Button>
            )}
        </div>
    );
}
