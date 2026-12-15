import { describe, expect, it } from "vitest";
import { buildDiscussionPrompt } from "./discussion";

const item = (score: number) => ({ draft: { title: "T", objective: "O" }, score, advice: "具体的に", issues: ["曖昧"] });

describe("buildDiscussionPrompt", () => {
    it("asks for a rewrite below 40 and holds the proposal back", () => {
        const text = buildDiscussionPrompt("add", [item(20)]);
        expect(text).toContain("書き直す");
        expect(text).toContain("提案は出さない");
    });

    it("iterates on advice between 40 and 69 and names the right tool mode", () => {
        expect(buildDiscussionPrompt("setup", [item(55), item(80)])).toContain("initial（count=2）");
        const edit = buildDiscussionPrompt("edit", [item(60)], "pid");
        expect(edit).toContain("modify");
        expect(edit).toContain("pid");
        expect(edit).not.toContain("書き直す");
    });
});
