import { describe, expect, it } from "vitest";
import { normalizeRelevance } from "./schema";
import { scoreBand } from "./config";

const item = (index: number, relevance: number, roadmap_fit: number, clarity: number) => ({ index, relevance, roadmap_fit, clarity, advice: " a ", issues: [" x ", ""] });

describe("normalizeRelevance", () => {
    it("clamps parts and sums them in code", () => {
        const [first] = normalizeRelevance({ results: [item(0, 99, 99, 99)] }, 1)!;
        expect(first.score).toBe(100);
        expect(first.passed).toBe(true);
        expect(first.issues).toEqual(["x"]);
        expect(normalizeRelevance({ results: [item(0, -5, 10.4, 5)] }, 1)![0].score).toBe(15);
    });

    it("requires exactly one result per draft", () => {
        expect(normalizeRelevance({ results: [item(0, 1, 1, 1)] }, 2)).toBeNull();
        expect(normalizeRelevance({ results: [item(0, 1, 1, 1), item(0, 1, 1, 1)] }, 2)).toBeNull();
        expect(normalizeRelevance({ results: [item(1, 40, 30, 0), item(0, 10, 10, 10)] }, 2)!.map(score => score.score)).toEqual([30, 70]);
        expect(normalizeRelevance("nope", 1)).toBeNull();
    });

    it("bands scores at 40 and 70", () => {
        expect([39, 40, 69, 70].map(scoreBand)).toEqual(["rewrite", "discuss", "discuss", "pass"]);
    });
});
