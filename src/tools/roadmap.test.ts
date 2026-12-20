import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadRoadmap } from "@/lib/phases/data";
import { scoreDrafts } from "@/lib/phases/score-drafts";
import { proposePhases } from "./roadmap";
import type { ProjectPhase } from "@/lib/phases/types";

vi.mock("@/lib/phases/data", () => ({ loadRoadmap: vi.fn(), loadProjectPhase: vi.fn() }));
vi.mock("@/utils/supabase/server", () => ({ createClient: () => ({}), requireUser: async () => ({ id: "user" }) }));
vi.mock("@/lib/phases/score-drafts", () => ({ scoreDrafts: vi.fn() }));
vi.mock("@/lib/phases/approval-token", () => ({
    draftSubjectHash: (op: string) => `hash:${op}`,
    signApproval: ({ subjectHash }: { subjectHash: string }) => `token:${subjectHash}`,
}));

const projectId = "38a29f98-168c-4293-9b63-0c0dbb97f010";
const draft = { title: "Practice", objective: "Complete a short exercise", description: "", completion_criteria: "" };
const active = { id: "f67a8aaf-a2ee-4f51-8890-77ebed74f1bd", position: 1, status: "active" } as ProjectPhase;

function useRoadmap(phases: ProjectPhase[] = []) {
    vi.mocked(loadRoadmap).mockResolvedValue({
        status: "active", final_goal: "Make a film", roadmap_version: 0, expansion_prompts: {}, project_phases: phases, phases,
    });
}

function propose(count: number, phases: typeof draft[]) {
    return proposePhases.execute(
        { project_id: projectId, mode: "initial", count, phases, operations: [] },
        { toolCallId: "proposal-fixture", messages: [], context: {} },
    );
}

describe("initial roadmap proposal tool", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useRoadmap();
    });

    it.each([1, 2, 3])("returns a draft with exactly %i user-selected phases", async (count) => {
        const phases = Array.from({ length: count }, (_, index) => ({ ...draft, title: `Phase ${index + 1}` }));
        await expect(propose(count, phases)).resolves.toEqual({ mode: "initial", projectId, version: 0, phases, approvals: phases.map((_, index) => `token:hash:initial:${index}`) });
        expect(loadRoadmap).toHaveBeenCalledExactlyOnceWith({}, projectId);
        // the AI's own draft is never scored
        expect(scoreDrafts).not.toHaveBeenCalled();
    });

    it("rejects counts outside onboarding limits and a draft with the wrong number of phases", async () => {
        await expect(propose(0, [])).rejects.toThrow();
        await expect(propose(4, [draft, draft, draft, draft])).rejects.toThrow();
        await expect(propose(2, [draft])).rejects.toThrow();
    });

    it("rejects initial proposals once the project already has a roadmap", async () => {
        useRoadmap([active]);
        await expect(propose(1, [draft])).rejects.toThrow();
    });
});
