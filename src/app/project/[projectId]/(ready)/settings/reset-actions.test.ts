import { describe, expect, it, vi } from "vitest";

const dependencies = vi.hoisted(() => ({
    rpc: vi.fn(),
    purge: vi.fn(),
    revalidate: vi.fn(),
}));

vi.mock("@/lib/journey/evidence-db", () => ({ purgeResetEvidenceFolder: dependencies.purge }));
vi.mock("@/utils/supabase/actions", () => ({
    createActionClient: async () => ({ rpc: dependencies.rpc }),
}));
vi.mock("@/utils/supabase/server", () => ({ requireUser: async () => ({ id: "fixture-owner" }) }));
vi.mock("next/cache", () => ({ revalidatePath: dependencies.revalidate }));

import { resetProject, retryProjectResetEvidence } from "./reset-actions";

describe("reset evidence storage recovery", () => {
    it("leaves cleanup pending after a deletion failure and acknowledges once after retry", async () => {
        const projectId = "55eebe6f-8edb-4e36-a2d9-e34694517b1c";
        let resetCommitted = false;
        let queued = false;
        dependencies.rpc.mockImplementation(async (operation: string) => {
            if (operation === "project_reset") {
                resetCommitted = true;
                queued = true;
            } else if (operation === "pending_reset_evidence") {
                return { data: queued ? [{ record_id: "42" }] : [], error: null };
            } else if (operation === "finish_reset_evidence") {
                queued = false;
            } else {
                throw new Error(`Unexpected RPC: ${operation}`);
            }
            return { error: null };
        });
        dependencies.purge.mockRejectedValueOnce(new Error("Injected Storage deletion failure"));
        dependencies.purge.mockImplementationOnce(async () => {
            expect(resetCommitted).toBe(true);
            expect(queued).toBe(true);
        });

        const result = await resetProject(projectId, {
            selected: { mode: "full" },
            confirmedName: "Disposable QA",
            preview: { record_count: 1, task_xp: 0, unattributed_count: 0, phase_count: 1, roadmap_version: 1 },
            requestId: "e80c9dae-e4dd-4b04-8bc0-1f7f814b64fb",
        });
        expect(result).toEqual({ ok: true, cleanupPending: true });
        expect(resetCommitted).toBe(true);
        expect(queued).toBe(true);
        expect(dependencies.rpc.mock.calls.filter(([name]) => name === "finish_reset_evidence")).toHaveLength(0);

        await expect(retryProjectResetEvidence(projectId)).resolves.toEqual({ pending: false });
        await expect(retryProjectResetEvidence(projectId)).resolves.toEqual({ pending: false });
        expect(dependencies.purge).toHaveBeenCalledTimes(2);
        expect(dependencies.purge.mock.calls[0][1]).toBe(`fixture-owner/${projectId}/42`);
        expect(dependencies.rpc.mock.calls.filter(([name]) => name === "project_reset")).toHaveLength(1);
        expect(dependencies.rpc.mock.calls.filter(([name]) => name === "finish_reset_evidence")).toHaveLength(1);
    });
});
