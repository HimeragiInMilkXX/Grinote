import { z } from "zod";
import type { ProjectPhase } from "./types";

const inviteKind = z.enum(["C", "B"]);
const inviteSource = z.enum(["activation", "review"]);
const marks = z.object({ C: z.boolean().optional(), B: z.boolean().optional(), A: z.boolean().optional() });
const expansionStateSchema = z.object({
    boundary_phase_id: z.string().uuid().nullable().default(null),
    shown: marks.default({}),
    dismissed: marks.default({}),
    offer: z.object({ phase_id: z.string().uuid(), kinds: z.array(inviteKind).min(1).max(2), opened: z.boolean() }).optional(),
    grant: z.object({ phase_id: z.string().uuid(), source: inviteSource }).optional(),
});

export type PhaseExpansionState = z.infer<typeof expansionStateSchema>;

export type ExpansionScope = {
    phaseId: string;
    boundaryId: string;
    source: z.infer<typeof inviteSource>;
};

type ExpansionPhase = Pick<ProjectPhase, "id" | "position" | "status">;

export function manualExpansionEligible(phases: readonly ExpansionPhase[]): boolean {
    const counted = phases.filter(phase => phase.status !== "skipped");
    const completed = counted.filter(phase => phase.status === "completed").length;
    return counted.length > 0 && completed * 3 >= counted.length * 2;
}

export function currentRoadmapBoundary(phases: readonly ExpansionPhase[]): string | null {
    const planned = phases.filter(phase => phase.status === "active" || phase.status === "upcoming");
    return planned.reduce<ExpansionPhase | null>((last, phase) => !last || last.position < phase.position ? phase : last, null)?.id ?? null;
}

export function readPhaseExpansionState(raw: unknown, phases: readonly ExpansionPhase[]): PhaseExpansionState {
    const boundary = currentRoadmapBoundary(phases);
    const parsed = expansionStateSchema.safeParse(raw);
    return parsed.success && parsed.data.boundary_phase_id === boundary
        ? parsed.data : { boundary_phase_id: boundary, shown: {}, dismissed: {} };
}

export function getReviewExpansionScope(state: PhaseExpansionState, phaseId: string): ExpansionScope | null {
    return state.boundary_phase_id === phaseId && !state.dismissed.A
        ? { phaseId, boundaryId: phaseId, source: "review" } : null;
}

export function allowedExpansionBoundary(phases: readonly ExpansionPhase[], state: PhaseExpansionState) {
    if (manualExpansionEligible(phases)) return { allowed: true as const, boundaryId: null };
    const phaseId = phases.find(phase => phase.status === "active")?.id;
    if (phaseId && state.grant?.phase_id === phaseId && state.boundary_phase_id) {
        return { allowed: true as const, boundaryId: state.boundary_phase_id };
    }
    return { allowed: false as const };
}
