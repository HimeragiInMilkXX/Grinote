import { describe, expect, it } from "vitest";
import { phaseReadiness } from "./readiness-rules";

const action = {
    isAction: true, isRoot: false, isLoop: false, isCompleted: true,
    repetitions_required: 1, repetitions_completed: 0,
};

describe("phase readiness", () => {
    it("requires at least one action and ignores labels and root", () => {
        expect(phaseReadiness([{ ...action, isRoot: true }, { ...action, isAction: false }])).toEqual({ total: 0, done: 0, ready: false });
    });

    it("requires an action's own completion and a finite loop's repetitions", () => {
        const loop = { ...action, isLoop: true, repetitions_required: 3, repetitions_completed: 2 };
        expect(phaseReadiness([action, { ...action, isCompleted: false }, loop])).toEqual({ total: 3, done: 1, ready: false });
        expect(phaseReadiness([action, { ...loop, repetitions_completed: 3 }])).toEqual({ total: 2, done: 2, ready: true });
    });
});
