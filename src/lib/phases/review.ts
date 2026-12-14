import { z } from "zod";
import { phaseDraftSchema, roadmapOperationSchema, roadmapRequestSchema } from "./roadmap";
import type { PhaseOutcome, ProjectPhase } from "./types";

export const reviewReflectionFields = [
    { key: "progress", label: "どんなことができるようになりましたか？" },
    { key: "challenges", label: "どこでつまずきましたか？" },
    { key: "next", label: "次に何を試したいですか？" },
] as const;

export const phaseReflectionSchema = z.object({
    progress: z.string().max(4000).default(""),
    challenges: z.string().max(4000).default(""),
    next: z.string().max(4000).default(""),
});

export type PhaseReflection = z.infer<typeof phaseReflectionSchema>;

export const phaseReviewRequestSchema = roadmapRequestSchema.extend({ phaseId: z.string().uuid() });

export const phaseReviewChoiceSchema = z.discriminatedUnion("outcome", [
    z.object({ outcome: z.literal("advance") }),
    z.object({ outcome: z.literal("extend") }),
    z.object({ outcome: z.literal("consolidate"), phase: phaseDraftSchema }),
    z.object({ outcome: z.literal("redirect"), operations: z.array(roadmapOperationSchema).min(1).max(100) }),
    z.object({ outcome: z.literal("complete_project") }),
]);

export type PhaseReviewChoice = z.infer<typeof phaseReviewChoiceSchema>;

export const phaseReviewLabel: Record<PhaseOutcome | "extend", string> = {
    advance: "次のフェーズに進む",
    extend: "現在のフェーズを延長",
    consolidate: "定着のためのフェーズを追加",
    redirect: "進む方向を見直す",
    complete_project: "プロジェクトを完了",
};

export function phaseReviewOperations(choice: PhaseReviewChoice) {
    if (choice.outcome === "redirect") return choice.operations;
    if (choice.outcome === "consolidate") return [{ kind: "add" as const, draft: choice.phase }];
    return [];
}

export function readPhaseReflection(value: unknown): PhaseReflection {
    const parsed = phaseReflectionSchema.safeParse(value);
    return parsed.success ? parsed.data : phaseReflectionSchema.parse({});
}

export function validateReviewChoice(choice: PhaseReviewChoice, phases: ProjectPhase[]): string | null {
    const upcoming = new Set(phases.filter(phase => phase.status === "upcoming").map(phase => phase.id));
    if (choice.outcome === "advance" && upcoming.size === 0) return "次の予定フェーズを追加してください。";
    if (choice.outcome !== "redirect") return null;
    let additions = 0;
    for (const operation of choice.operations) {
        if (operation.kind === "add") {
            additions++;
        } else if (!upcoming.has(operation.phaseId)) {
            return "見直しの対象には予定フェーズを指定してください。";
        } else if (operation.kind === "skip" || operation.kind === "delete") {
            upcoming.delete(operation.phaseId);
        }
    }
    if (additions > 3) return "一度に追加できるフェーズは3件までです。";
    return upcoming.size + additions === 0 ? "見直し後のロードマップには次のフェーズが必要です。" : null;
}

const summaryItems = z.array(z.string().trim().min(1).max(600)).max(6);
export const phaseSummarySchema = z.object({
    recorded_facts: summaryItems.describe("Verifiable observations from recorded tasks and focus time."),
    user_reported: summaryItems.describe("What the user said in their own reflections."),
    ai_interpretation: summaryItems.describe("Tentative interpretation, supported by the supplied data."),
    recommendations: summaryItems.describe("Actionable suggestions for follow-up work."),
});
