/**
 * Display-only: hides the period at the end of each line (「です。」→「です」).
 * Stored data and editable inputs keep the raw text; apply this where text is rendered read-only.
 */

// One trailing 。 / ． / ASCII "." (not part of ".." or "..."). A "…" is not a period.
const TRAILING = /(?:[。．]|(?<![.．])\.)$/u;
// "1." alone on a line is a list marker, not a sentence end.
const LIST_MARKER = /^\s*\d+\.$/;

function stripEnd(text: string): string {
    const body = text.trimEnd();
    if (!body || LIST_MARKER.test(body)) return text;
    return body.replace(TRAILING, "") + text.slice(body.length);
}

/** Removes the trailing period of every line. Periods inside a line, before a closing quote or bracket, and "..." stay. */
export function stripTrailingPeriods<T extends string | null | undefined>(text: T): T {
    if (!text) return text;
    return (text as string).split("\n").map(stripEnd).join("\n") as T;
}

type MdNode = { type: string; value?: string; children?: MdNode[] };

const PHRASING_CONTAINERS = new Set(["paragraph", "heading", "tableCell"]);
const INLINE_WRAPPERS = new Set(["emphasis", "strong", "delete", "link", "linkReference"]);

/** Soft newlines inside a text node end a line; its last line ends the node only when `atEnd`. */
function stripText(node: MdNode, atEnd: boolean) {
    if (!node.value) return;
    const lines = node.value.split("\n");
    const last = lines.length - 1;
    node.value = lines.map((line, index) => index < last || atEnd ? stripEnd(line) : line).join("\n");
}

function stripPhrasing(parent: MdNode, atEnd: boolean) {
    const children = parent.children ?? [];
    children.forEach((child, index) => {
        const ends = (atEnd && index === children.length - 1) || children[index + 1]?.type === "break";
        if (child.type === "text") stripText(child, ends);
        else if (INLINE_WRAPPERS.has(child.type)) stripPhrasing(child, ends);
    });
}

function walk(node: MdNode) {
    if (PHRASING_CONTAINERS.has(node.type)) return stripPhrasing(node, true);
    // code, inlineCode and raw html are left alone
    if (node.type === "code" || node.type === "html") return;
    node.children?.forEach(walk);
}

/** remark plugin: `remarkPlugins={[remarkGfm, remarkStripTrailingPeriods]}` */
export function remarkStripTrailingPeriods() {
    return (tree: MdNode) => walk(tree);
}
