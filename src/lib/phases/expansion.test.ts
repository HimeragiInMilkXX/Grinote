import { describe, expect, it } from "vitest";
import { allowedExpansionBoundary, currentRoadmapBoundary, getReviewExpansionScope, phaseAdditionEligible, readPhaseExpansionState } from "./expansion";
import type { PhaseStatus } from "./types";

const phase = (number: number, status: PhaseStatus) => ({ id: `2c47399d-707e-4d2d-aa97-20d389ab8b0${number}`, position: number, status });

describe("roadmap expansion", () => {
    it("allows additions once at least one phase is completed", () => {
        const active = phase(3, "active");
        expect(phaseAdditionEligible([])).toBe(false);
        expect(phaseAdditionEligible([active, phase(4, "upcoming"), phase(5, "skipped")])).toBe(false);
        expect(phaseAdditionEligible([phase(1, "completed"), active])).toBe(true);
    });

    it("discards obsolete offers and never uses a stale or dismissed invitation to qualify", () => {
        const active = phase(2, "active");
        const state = { boundary_phase_id: active.id, shown: { B: true, C: true }, dismissed: {}, grant: { phase_id: active.id, source: "activation" } };
        expect(allowedExpansionBoundary([active], readPhaseExpansionState(state, [active]))).toEqual({ allowed: true, boundaryId: active.id });
        expect(allowedExpansionBoundary([active], readPhaseExpansionState({ ...state, grant: undefined }, [active]))).toEqual({ allowed: false });
        const expanded = [active, phase(3, "upcoming")];
        expect(allowedExpansionBoundary(expanded, readPhaseExpansionState(state, expanded))).toEqual({ allowed: false });
        expect(currentRoadmapBoundary(expanded.slice().reverse())).toBe(expanded[1].id);
        // a completed phase qualifies without any invitation
        expect(allowedExpansionBoundary([phase(1, "completed"), active], readPhaseExpansionState({}, [phase(1, "completed"), active]))).toEqual({ allowed: true, boundaryId: null });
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
