import { describe, expect, it } from "vitest";
import { exportFileName, markdownToBlocks, messageToExport } from "./export-chat";

describe("markdownToBlocks", () => {
    it("flattens headings, bullets, code and inline marks", () => {
        const blocks = markdownToBlocks("# 見出し\n本文 **太字** と `code` と [link](http://x)\n\n- 一つ目\n1. 二つ目\n```\nx = 1\n```");
        expect(blocks).toEqual([
            { kind: "heading", text: "見出し" },
            { kind: "paragraph", text: "本文 太字 と code と link" },
            { kind: "bullet", text: "一つ目" },
            { kind: "bullet", text: "二つ目" },
            { kind: "code", text: "x = 1" },
        ]);
    });
});

describe("messageToExport", () => {
    it("keeps text, labels tool calls once and drops reasoning", () => {
        const message = messageToExport({ role: "assistant", parts: [
            { type: "reasoning", text: "secret" }, { type: "tool-get_roadmap" }, { type: "tool-get_roadmap" }, { type: "text", text: "こんにちは" },
        ] });
        expect(message.steps).toEqual(["ツール：get_roadmap"]);
        expect(JSON.stringify(message)).not.toContain("secret");
        expect(message.blocks).toEqual([{ kind: "paragraph", text: "こんにちは" }]);
    });
});

describe("exportFileName", () => {
    it("uses the local date and time", () => {
        expect(exportFileName(new Date(2026, 11, 4, 9, 5))).toBe("grinote-chat-20261204-0905.pdf");
    });
});
