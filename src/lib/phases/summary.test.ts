import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/provider", () => ({ getDefaultModelId: () => "fixture", getModelWithFallback: () => ({}) }));
vi.mock("ai", () => ({ generateText: vi.fn(), Output: { object: vi.fn() } }));

import { generateText } from "ai";
import { runPhaseSummary } from "./summary";

const context = {
    dream: "Complete a short film", title: "Practice", objective: "Learn basics", completion_criteria: "",
    reflection: { progress: "", challenges: "", next: "" }, recent_records: [],
};

describe("phase summaries", () => {
    afterEach(() => vi.restoreAllMocks());

    it("returns a recoverable failure on provider error", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        vi.mocked(generateText).mockRejectedValueOnce(new Error("model unavailable"));
        expect(await runPhaseSummary(context)).toBeNull();
    });

    it("accepts a later retry with valid structured output", async () => {
        const output = { recorded_facts: [], user_reported: [], ai_interpretation: [], recommendations: ["次の作業を記録する"] };
        vi.mocked(generateText).mockResolvedValueOnce({ output } as Awaited<ReturnType<typeof generateText>>);
        expect(await runPhaseSummary(context)).toEqual(output);
    });
});
