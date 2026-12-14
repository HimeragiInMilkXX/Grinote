import type { ProjectPhase } from "./types";

type ResetPhase = Pick<ProjectPhase, "id" | "position" | "status">;
type ResetSelection = { mode: "full" } | { mode: "phase"; phaseId: string };

export type ResetScope = {
    resetPhaseId: string | null;
    clearWorkIn: string[];
    returnToUpcoming: string[];
    deletePhases: string[];
};

export function planPhaseReset(phases: readonly ResetPhase[], selection: ResetSelection): ResetScope | null {
    if (selection.mode === "full") {
        const ids = phases.map(phase => phase.id);
        return { resetPhaseId: null, clearWorkIn: ids, returnToUpcoming: [], deletePhases: ids };
    }
    const selected = phases.find(phase => phase.id === selection.phaseId);
    if (!selected || (selected.status !== "active" && selected.status !== "completed")) return null;
    const laterWork = phases.filter(phase => phase.position > selected.position && (phase.status === "active" || phase.status === "completed"));
    return {
        resetPhaseId: selected.id,
        clearWorkIn: [selected.id, ...laterWork.map(phase => phase.id)],
        returnToUpcoming: laterWork.map(phase => phase.id),
        deletePhases: [],
    };
}
