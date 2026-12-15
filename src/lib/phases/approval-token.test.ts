import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

beforeAll(() => { process.env.SUPABASE_SECRET_KEY = "test-secret"; });

describe("phase approval token", async () => {
    const { draftSubjectHash, signApproval, transitionSubjectHash, verifyApproval } = await import("./approval-token");
    const base = { projectId: "p", userId: "u", kind: "phase_draft" as const };
    const draft = { title: "A", objective: "B", description: "", completion_criteria: "" };

    it("binds the exact normalized draft and operation", () => {
        const subject = { ...base, subjectHash: draftSubjectHash("add", draft) };
        const token = signApproval(subject);
        expect(verifyApproval(token, subject)).toBe(true);
        expect(verifyApproval(token, { ...subject, subjectHash: draftSubjectHash("add", { ...draft, objective: "C" }) })).toBe(false);
        expect(verifyApproval(token, { ...subject, subjectHash: draftSubjectHash("edit:x", draft) })).toBe(false);
        expect(draftSubjectHash("add", { ...draft, title: " A " })).toBe(draftSubjectHash("add", draft));
    });

    it("rejects other users, kinds, expired and forged tokens", () => {
        const subject = { ...base, subjectHash: draftSubjectHash("add", draft) };
        const token = signApproval(subject, 1000);
        expect(verifyApproval(token, subject, 1000 + 31 * 60_000)).toBe(false);
        expect(verifyApproval(token, { ...subject, userId: "other" })).toBe(false);
        expect(verifyApproval(token, { ...subject, kind: "transition" })).toBe(false);
        expect(verifyApproval("x.y", subject)).toBe(false);
        expect(verifyApproval(undefined, subject)).toBe(false);
    });

    it("binds transitions to phase, choice and reflection", () => {
        const a = transitionSubjectHash("ph", { outcome: "advance" }, { progress: "x" });
        expect(a).toBe(transitionSubjectHash("ph", { outcome: "advance" }, { progress: "x" }));
        expect(a).not.toBe(transitionSubjectHash("ph", { outcome: "extend" }, { progress: "x" }));
        expect(a).not.toBe(transitionSubjectHash("ph", { outcome: "advance" }, { progress: "y" }));
    });
});
