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
    z.object({ kind: z.literal("restore"), phaseId }),
]);

export const roadmapRequestSchema = z.object({
    projectId: z.string().uuid(),
    version: z.number().int().nonnegative().max(2147483647),
    requestId: z.string().uuid(),
});

export type ScoreEntry = { op: string; draft: Partial<PhaseDraft> };

/** The add / edit entries of a set of operations, in order. Move, skip, delete and restore are not scored. */
export function scoredEntries(operations: readonly RoadmapOperation[]): ScoreEntry[] {
    return operations.flatMap(operation => operation.kind === "add" ? [{ op: "add", draft: operation.draft }]
        : operation.kind === "edit" ? [{ op: `edit:${operation.phaseId}`, draft: operation.draft }] : []);
}

export type ProposalScoring =
    | { ok: true; items: { index: number; score: number; relevance: number; roadmap_fit: number; clarity: number; advice: string; issues: string[]; passed: boolean; token: string | null }[]; remaining: number }
    | { ok: false; message: string };

type ProposalBase = { projectId: string; version: number; phases: PhaseDraft[]; /** AI-origin approval tokens, in `proposalEntries` order. */ approvals: string[] };
export type RoadmapProposalDraft = (ProposalBase & { mode: "initial" }) | (ProposalBase & {
    mode: "expansion" | "modify";
    operations: RoadmapOperation[];
    upcoming: Record<string, string>;
    boundaryId: string | null;
});

/** What a proposal needs scored, in the order the approvals are checked. */
export function proposalEntries(draft: RoadmapProposalDraft): ScoreEntry[] {
    return draft.mode === "initial"
        ? draft.phases.map((phase, index) => ({ op: `initial:${index}`, draft: phase }))
        : scoredEntries([...draft.operations, ...draft.phases.map(phase => ({ kind: "add" as const, draft: phase }))]);
}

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
    // Upcoming phases have no work yet: they are never viewable, whatever ID is requested.
    return phases.find(phase => phase.id === id && phase.status !== "upcoming")
        ?? phases.find(phase => phase.status === "active")
        ?? phases.findLast(phase => phase.status === "completed")
        ?? phases.find(phase => phase.status !== "upcoming")
        ?? null;
}

export const PHASE_GROUPS = [
    { status: "active", label: "進行中" },
    { status: "completed", label: "完了" },
    { status: "skipped", label: "スキップ" },
    { status: "upcoming", label: "予定" },
] as const;

/** The picker's 4 groups in display order; empty groups are dropped. */
export function groupPhases<T extends PhaseOption>(phases: readonly T[]) {
    return PHASE_GROUPS.map(group => ({ ...group, phases: phases.filter(phase => phase.status === group.status) })).filter(group => group.phases.length > 0);
}

export function phaseCookieName(projectId: string): string {
    return `grinote-phase-${projectId}`;
}

export function phaseStatusLabel(phase: PhaseOption): string {
    if (phase.status === "active") return phase.review_ready_at ? "振り返り可能" : "進行中";
    return { upcoming: "予定", completed: "完了", skipped: "スキップ" }[phase.status];
}

export function phaseHref(projectId: string, page: "roadmap" | "tree" | "journey", id?: string): string {
    return `/project/${projectId}/${page}${id ? `?phase=${encodeURIComponent(id)}` : ""}`;
}
