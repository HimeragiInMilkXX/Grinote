import { describe, expect, it } from "vitest";
import { normalizeJudgement } from "./schema";

describe("normalizeJudgement", () => {
    it("clears missing items and suggestions when accepted", () => {
        expect(normalizeJudgement({ accepted: true, reason: " ok ", missing: ["x"], suggestions: ["y"] })).toEqual({ accepted: true, reason: "ok", missing: [], suggestions: [] });
    });

    it("keeps a rejection's reasons and trims lists", () => {
        const result = normalizeJudgement({ accepted: false, reason: "足りない", missing: [" a ", "", "b"], suggestions: [] });
        expect(result).toMatchObject({ accepted: false, missing: ["a", "b"] });
    });

    it("refuses unusable output and empty rejections", () => {
        expect(normalizeJudgement({ accepted: false, reason: " ", missing: [], suggestions: [] })).toBeNull();
        expect(normalizeJudgement({ accepted: "yes" })).toBeNull();
        expect(normalizeJudgement(null)).toBeNull();
    });
});
