import { describe, expect, it } from "vitest";
import { groupPhases, phaseDraftSchema, resolveViewedPhase, type PhaseOption } from "./roadmap";

const phase = (id: string, status: PhaseOption["status"], position: number): PhaseOption => (
    { id, title: id, status, position, review_ready_at: null }
);

describe("viewed phase", () => {
    const phases = [phase("past", "completed", 1), phase("active", "active", 2), phase("next", "upcoming", 3)];

    it("selects history without changing active status and ignores upcoming IDs", () => {
        expect(resolveViewedPhase(phases, "past")).toBe(phases[0]);
        expect(resolveViewedPhase(phases, "next")).toBe(phases[1]);
        expect(resolveViewedPhase([phases[2]], "next")).toBeNull();
        expect(resolveViewedPhase(phases, undefined)).toBe(phases[1]);
    });

    it("falls back safely for unknown or repeated IDs and has an empty setup state", () => {
        expect(resolveViewedPhase(phases, "unknown")).toBe(phases[1]);
        expect(resolveViewedPhase(phases, ["past", "next"])).toBe(phases[1]);
        expect(resolveViewedPhase(phases.filter(item => item.status !== "active"), undefined)).toBe(phases[0]);
        expect(resolveViewedPhase([], "past")).toBeNull();
    });
});

describe("phase drafts", () => {
    it("trims fields and rejects blank goals", () => {
        const input = { title: " First ", objective: " Goal ", description: "", completion_criteria: "" };
        expect(phaseDraftSchema.parse(input)).toMatchObject({ title: "First", objective: "Goal" });
        expect(phaseDraftSchema.safeParse({ ...input, objective: " " }).success).toBe(false);
    });
});

describe("phase picker groups", () => {
    it("orders groups active, completed, skipped, upcoming and drops empty ones", () => {
        const items = [phase("a", "upcoming", 4), phase("b", "completed", 1), phase("c", "active", 2), phase("d", "skipped", 3)];
        expect(groupPhases(items).map(group => group.label)).toEqual(["進行中", "完了", "スキップ", "予定"]);
        expect(groupPhases([items[1]]).map(group => group.status)).toEqual(["completed"]);
    });
});
