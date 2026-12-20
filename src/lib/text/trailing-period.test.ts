import { describe, expect, it } from "vitest";
import { remarkStripTrailingPeriods, stripTrailingPeriods } from "./trailing-period";

describe("stripTrailingPeriods", () => {
    it("removes 。 ． and a single . at the end of every line", () => {
        expect(stripTrailingPeriods("今日は晴れです。\n明日は雨です。")).toBe("今日は晴れです\n明日は雨です");
        expect(stripTrailingPeriods("全角です．")).toBe("全角です");
        expect(stripTrailingPeriods("Done.\nNext.")).toBe("Done\nNext");
    });

    it("ignores trailing spaces and keeps them", () => {
        expect(stripTrailingPeriods("です。  ")).toBe("です  ");
    });

    it("keeps periods inside a line and before closing quotes or brackets", () => {
        expect(stripTrailingPeriods("A。B。C")).toBe("A。B。C");
        expect(stripTrailingPeriods("彼は「行く。」と言った")).toBe("彼は「行く。」と言った");
        expect(stripTrailingPeriods("「行きます。」")).toBe("「行きます。」");
        expect(stripTrailingPeriods("version 1.2 です")).toBe("version 1.2 です");
    });

    it("keeps ellipses and list markers", () => {
        expect(stripTrailingPeriods("つづく...")).toBe("つづく...");
        expect(stripTrailingPeriods("つづく…")).toBe("つづく…");
        expect(stripTrailingPeriods("1.\n2.")).toBe("1.\n2.");
    });

    it("removes only one period", () => {
        expect(stripTrailingPeriods("ええ。。")).toBe("ええ。");
    });

    it("passes null, undefined and empty through", () => {
        expect(stripTrailingPeriods(null)).toBeNull();
        expect(stripTrailingPeriods(undefined)).toBeUndefined();
        expect(stripTrailingPeriods("")).toBe("");
    });
});

const text = (value: string) => ({ type: "text", value });
const run = (tree: object) => { remarkStripTrailingPeriods()(tree as never); return tree; };

describe("remarkStripTrailingPeriods", () => {
    it("strips the end of paragraphs, headings, list items and table cells", () => {
        const tree = { type: "root", children: [
            { type: "paragraph", children: [text("一行目。\n二行目。")] },
            { type: "heading", children: [text("見出し。")] },
            { type: "list", children: [{ type: "listItem", children: [{ type: "paragraph", children: [text("項目。")] }] }] },
            { type: "table", children: [{ type: "tableRow", children: [{ type: "tableCell", children: [text("セル。")] }] }] },
        ] };
        expect(JSON.stringify(run(tree))).toBe(JSON.stringify({ type: "root", children: [
            { type: "paragraph", children: [text("一行目\n二行目")] },
            { type: "heading", children: [text("見出し")] },
            { type: "list", children: [{ type: "listItem", children: [{ type: "paragraph", children: [text("項目")] }] }] },
            { type: "table", children: [{ type: "tableRow", children: [{ type: "tableCell", children: [text("セル")] }] }] },
        ] }));
    });

    it("keeps mid-line periods across inline nodes and strips before a line break", () => {
        const tree = { type: "paragraph", children: [text("前。"), { type: "strong", children: [text("重要です。")] }, text("続き。"), { type: "break" }, text("次。")] };
        run(tree);
        expect(tree.children[0]).toEqual(text("前。"));
        expect(tree.children[1]).toEqual({ type: "strong", children: [text("重要です。")] });
        expect(tree.children[2]).toEqual(text("続き"));
        expect(tree.children[4]).toEqual(text("次"));
    });

    it("strips a period inside a trailing emphasis and leaves code alone", () => {
        const tree = { type: "root", children: [
            { type: "paragraph", children: [text("見て "), { type: "emphasis", children: [text("ここ。")] }] },
            { type: "code", value: "print('x')." },
            { type: "paragraph", children: [text("使う "), { type: "inlineCode", value: "a." }, text("。")] },
        ] };
        run(tree);
        expect(tree.children[0]).toEqual({ type: "paragraph", children: [text("見て "), { type: "emphasis", children: [text("ここ")] }] });
        expect(tree.children[1]).toEqual({ type: "code", value: "print('x')." });
        expect(tree.children[2]).toEqual({ type: "paragraph", children: [text("使う "), { type: "inlineCode", value: "a." }, text("")] });
    });
});
