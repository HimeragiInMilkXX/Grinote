import { describe, expect, it } from "vitest";
import { phaseReviewChoiceSchema, phaseReviewOperations, readPhaseReflection, validateReviewChoice } from "./review";
import type { ProjectPhase } from "./types";

const phase = { title: "Follow-up", objective: "Practice", description: "", completion_criteria: "" };
const upcoming = { id: "4b068a92-580a-46b2-b4a5-179bc2bd701b", status: "upcoming" } as ProjectPhase;

describe("phase review", () => {
    it("keeps an empty reflection valid and limits draft fields", () => {
        expect(readPhaseReflection({ progress: "Practiced" })).toEqual({ progress: "Practiced", challenges: "", next: "" });
        expect(readPhaseReflection({ progress: 1 })).toEqual({ progress: "", challenges: "", next: "" });
    });

    it("supports four close outcomes and the non-closing Extend outcome", () => {
        expect(phaseReviewChoiceSchema.parse({ outcome: "extend" })).toEqual({ outcome: "extend" });
        expect(phaseReviewOperations({ outcome: "advance" })).toEqual([]);
        expect(phaseReviewOperations({ outcome: "complete_project" })).toEqual([]);
        expect(phaseReviewOperations({ outcome: "consolidate", phase })).toEqual([{ kind: "add", draft: phase }]);
        expect(phaseReviewOperations({ outcome: "redirect", operations: [{ kind: "add", draft: phase }] })).toHaveLength(1);
    });

    it("requires an eligible successor and prevents editing historical phases", () => {
        expect(validateReviewChoice({ outcome: "advance" }, [])).not.toBeNull();
        expect(validateReviewChoice({ outcome: "advance" }, [upcoming])).toBeNull();
        const skip = { kind: "skip" as const, phaseId: upcoming.id };
        expect(validateReviewChoice({ outcome: "redirect", operations: [skip] }, [upcoming])).not.toBeNull();
        expect(validateReviewChoice({ outcome: "redirect", operations: [skip, { kind: "add", draft: phase }] }, [upcoming])).toBeNull();
        expect(validateReviewChoice({ outcome: "redirect", operations: [skip, { kind: "add", draft: phase }] }, [{ ...upcoming, status: "completed" }])).not.toBeNull();
    });
});
