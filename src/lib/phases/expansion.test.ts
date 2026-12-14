import { describe, expect, it } from "vitest";
import { allowedExpansionBoundary, currentRoadmapBoundary, getReviewExpansionScope, manualExpansionEligible, readPhaseExpansionState } from "./expansion";
import type { PhaseStatus } from "./types";

const phase = (number: number, status: PhaseStatus) => ({ id: `2c47399d-707e-4d2d-aa97-20d389ab8b0${number}`, position: number, status });

describe("roadmap expansion", () => {
    it("uses the exact completed ratio, excluding skips and independent of order", () => {
        const past = [phase(1, "completed"), phase(2, "completed")];
        const active = phase(3, "active");
        expect(manualExpansionEligible([])).toBe(false);
        expect(manualExpansionEligible([...past, active])).toBe(true);
        expect(manualExpansionEligible([active, ...past.reverse(), phase(4, "skipped")])).toBe(true);
        expect(manualExpansionEligible([...past, active, phase(4, "upcoming")])).toBe(false);
    });

    it("discards obsolete offers and never uses a stale or dismissed invitation to qualify", () => {
        const past = phase(1, "completed");
        const active = phase(2, "active");
        const state = { boundary_phase_id: active.id, shown: { B: true, C: true }, dismissed: {}, grant: { phase_id: active.id, source: "activation" } };
        expect(allowedExpansionBoundary([past, active], readPhaseExpansionState(state, [past, active]))).toEqual({ allowed: true, boundaryId: active.id });
        expect(allowedExpansionBoundary([past, active], readPhaseExpansionState({ ...state, grant: undefined }, [past, active]))).toEqual({ allowed: false });
        const expanded = [past, active, phase(3, "upcoming")];
        expect(allowedExpansionBoundary(expanded, readPhaseExpansionState(state, expanded))).toEqual({ allowed: false });
        expect(currentRoadmapBoundary(expanded.slice().reverse())).toBe(expanded[2].id);
    });

    it("offers final review expansion only at the boundary and respects dismissal", () => {
        const active = phase(1, "active");
        const upcoming = phase(2, "upcoming");
        const review = getReviewExpansionScope(readPhaseExpansionState({}, [active]), active.id);
        expect(review).toEqual({ phaseId: active.id, boundaryId: active.id, source: "review" });
        expect(getReviewExpansionScope(readPhaseExpansionState({}, [active, upcoming]), active.id)).toBeNull();
        expect(getReviewExpansionScope(readPhaseExpansionState({ boundary_phase_id: active.id, dismissed: { A: true } }, [active]), active.id)).toBeNull();
    });
});
