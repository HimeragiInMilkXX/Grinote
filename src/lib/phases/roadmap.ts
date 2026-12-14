import { z } from "zod";
import type { PhaseDraft, ProjectPhase, RoadmapOperation } from "./types";

const title = z.string().trim().min(1).max(400);
const objective = z.string().trim().min(1).max(4000);
const detail = z.string().trim().max(4000);

export const phaseDraftSchema = z.object({
    title,
    objective,
    description: detail,
    completion_criteria: detail,
});

export const initialPhaseDraftsSchema = z.array(phaseDraftSchema).min(1).max(3);

const phaseId = z.string().uuid();
export const roadmapOperationSchema = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("add"), draft: phaseDraftSchema }),
    z.object({ kind: z.literal("edit"), phaseId, draft: phaseDraftSchema.partial() }),
    z.object({ kind: z.literal("delete"), phaseId }),
    z.object({ kind: z.literal("skip"), phaseId }),
    z.object({ kind: z.literal("move"), phaseId, direction: z.union([z.literal(-1), z.literal(1)]) }),
]);

export const roadmapRequestSchema = z.object({
    projectId: z.string().uuid(),
    version: z.number().int().nonnegative().max(2147483647),
    requestId: z.string().uuid(),
});

type ProposalBase = { projectId: string; version: number; phases: PhaseDraft[] };
export type RoadmapProposalDraft = (ProposalBase & { mode: "initial" }) | (ProposalBase & {
    mode: "expansion" | "modify";
    operations: RoadmapOperation[];
    upcoming: Record<string, string>;
    boundaryId: string | null;
});

export function roadmapOperationsProblem(mode: "expansion" | "modify", drafts: PhaseDraft[], operations: RoadmapOperation[], phases: readonly ProjectPhase[]) {
    const upcoming = new Set(phases.filter(phase => phase.status === "upcoming").map(phase => phase.id));
    let additions = 0;
    let removals = 0;
    for (const operation of operations) {
        if (operation.kind === "add") additions++;
        else if (!upcoming.has(operation.phaseId)) return "変更の対象には予定フェーズを指定してください。";
        else if (operation.kind === "skip" || operation.kind === "delete") {
            removals++;
            upcoming.delete(operation.phaseId);
        }
    }
    if (mode === "expansion" && (drafts.length < 1 || drafts.length > 3 || additions)) return "追加するフェーズを1〜3件にしてください。";
    if (mode === "modify" && (drafts.length || !operations.length || additions > removals || additions > 3)) return "見直しで予定フェーズの数を増やすことはできません。";
    return null;
}

export type PhaseOption = Pick<ProjectPhase, "id" | "title" | "position" | "status" | "review_ready_at"> & { review_dismissed_at?: string | null };

export function resolveViewedPhase<T extends PhaseOption>(phases: readonly T[], requested: unknown): T | null {
    const id = typeof requested === "string" ? requested : undefined;
    return phases.find(phase => phase.id === id)
        ?? phases.find(phase => phase.status === "active")
        ?? phases.findLast(phase => phase.status === "completed")
        ?? phases[0]
        ?? null;
}

export function phaseStatusLabel(phase: PhaseOption): string {
    if (phase.status === "active") return phase.review_ready_at ? "振り返り可能" : "進行中";
    return { upcoming: "予定", completed: "完了", skipped: "スキップ" }[phase.status];
}

export function phaseHref(projectId: string, page: "roadmap" | "tree" | "journey", id?: string): string {
    return `/project/${projectId}/${page}${id ? `?phase=${encodeURIComponent(id)}` : ""}`;
}
