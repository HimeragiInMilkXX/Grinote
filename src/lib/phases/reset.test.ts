import { describe, expect, it } from "vitest";
import { planPhaseReset } from "./reset";

const phases = [
    { id: "kept", position: 1, status: "completed" },
    { id: "target", position: 2, status: "completed" },
    { id: "skipped", position: 3, status: "skipped" },
    { id: "later", position: 4, status: "active" },
    { id: "future", position: 5, status: "upcoming" },
] as const;

describe("reset scope", () => {
    it("keeps earlier, skipped, and upcoming phases outside the reset scope", () => {
        expect(planPhaseReset(phases, { mode: "phase", phaseId: "target" })).toEqual({
            resetPhaseId: "target", clearWorkIn: ["target", "later"], returnToUpcoming: ["later"], deletePhases: [],
        });
    });

    it("permits full scope but refuses phase resets for upcoming, skipped or unknown phases", () => {
        const all = phases.map(phase => phase.id);
        expect(planPhaseReset(phases, { mode: "full" })).toEqual({ resetPhaseId: null, clearWorkIn: all, returnToUpcoming: [], deletePhases: all });
        for (const phaseId of ["skipped", "future", "unknown"]) expect(planPhaseReset(phases, { mode: "phase", phaseId })).toBeNull();
    });
});
