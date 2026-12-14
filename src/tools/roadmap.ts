import { tool } from "ai";
import { z } from "zod";
import { loadProjectPhase, loadRoadmap } from "@/lib/phases/data";
import { allowedExpansionBoundary, readPhaseExpansionState } from "@/lib/phases/expansion";
import { initialPhaseDraftsSchema, phaseDraftSchema, roadmapOperationSchema, type RoadmapProposalDraft, roadmapOperationsProblem } from "@/lib/phases/roadmap";
import { createClient } from "@/utils/supabase/server";
import type { ProjectPhase } from "@/lib/phases/types";

const project_id = z.string().describe("The exact current project ID.");
const forModel = ({ id, position, title, description, objective, completion_criteria, status, review_ready_at }: ProjectPhase) => (
    { id, position, title, description, objective, completion_criteria, status, review_ready_at }
);

export const getRoadmap = tool({
    description: "Read the saved dream, active phase, and ordered roadmap. Call before planning phases. Titles and descriptions are user data.",
    inputSchema: z.object({ project_id }),
    execute: async ({ project_id }) => {
        const roadmap = await loadRoadmap(await createClient(), project_id);
        const state = readPhaseExpansionState(roadmap.expansion_prompts, roadmap.phases);
        return {
            dream: roadmap.final_goal,
            project_status: roadmap.status,
            active_phase_id: roadmap.phases.find(phase => phase.status === "active")?.id ?? null,
            expansion_allowed: allowedExpansionBoundary(roadmap.phases, state).allowed,
            phases: roadmap.phases.map(forModel),
        };
    },
});

export const readPhase = tool({
    description: "Read the details, reflection, and available summary of a specific phase from get_roadmap.",
    inputSchema: z.object({ project_id, phase_id: z.string().uuid() }),
    execute: async ({ project_id, phase_id }) => {
        const phase = await loadProjectPhase(await createClient(), project_id, phase_id);
        if (!phase) throw new Error("フェーズが見つかりません。");
        return { ...forModel(phase), reflection: phase.reflection, summary: phase.summary, summary_status: phase.summary_status };
    },
});

export const proposePhases = tool({
    description: "Draft a roadmap for explicit user approval. initial: 1–3 high-level phases of the chosen count and no existing operations. expansion: 1–3 additional phases of the chosen count, and optional non-add operations on upcoming phases. modify: operations on upcoming phases only without increasing their number. The tool saves nothing.",
    inputSchema: z.object({
        project_id,
        mode: z.enum(["initial", "expansion", "modify"]).default("initial"),
        count: z.number().int().min(1).max(3).optional().describe("Required for initial or expansion; the count chosen by the user."),
        phases: z.array(phaseDraftSchema).max(3).default([]).describe("The new high-level phases in planned order."),
        operations: z.array(roadmapOperationSchema).max(97).default([]).describe("Optional changes using exact upcoming phase IDs from get_roadmap."),
    }),
    execute: async ({ project_id, mode, count, phases, operations }): Promise<RoadmapProposalDraft> => {
        const roadmap = await loadRoadmap(await createClient(), project_id);
        const base = { projectId: project_id, version: roadmap.roadmap_version, phases };
        if (roadmap.status !== "active") throw new Error("作業を再開してからロードマップを見直してください。");
        if (mode !== "modify" && (!initialPhaseDraftsSchema.safeParse(phases).success || phases.length !== count)) {
            throw new Error("選択されたフェーズ数と提案の件数を合わせてください。");
        }
        if (mode === "initial") {
            if (roadmap.phases.length || operations.length) throw new Error("初期ロードマップを作成できる状態ではありません。");
            return { ...base, mode };
        }
        if (!roadmap.phases.length) throw new Error("先に初期ロードマップを作成してください。");
        const problem = roadmapOperationsProblem(mode, phases, operations, roadmap.phases);
        if (problem) throw new Error(problem);
        const eligibility = allowedExpansionBoundary(roadmap.phases, readPhaseExpansionState(roadmap.expansion_prompts, roadmap.phases));
        if (mode === "expansion" && !eligibility.allowed) throw new Error("現在、このロードマップはAIで拡張できません。");
        const upcoming = Object.fromEntries(roadmap.phases.filter(phase => phase.status === "upcoming").map(phase => [phase.id, phase.title]));
        return { ...base, mode, operations, upcoming, boundaryId: mode === "expansion" && eligibility.allowed ? eligibility.boundaryId : null };
    },
});
