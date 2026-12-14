import { tool } from "ai";
import { z } from "zod";
import { loadRoadmap } from "@/lib/phases/data";
import { loadPhaseReviewContext } from "@/lib/phases/summary";
import { phaseReviewChoiceSchema, validateReviewChoice } from "@/lib/phases/review";
import { createClient } from "@/utils/supabase/server";

const input = {
    project_id: z.string().describe("The current project ID."),
    phase_id: z.string().uuid().describe("The exact active phase ID from get_roadmap."),
};

export const getPhaseReviewContext = tool({
    description: "Read an active phase's reflection and recorded work before suggesting a review outcome. It contains no evidence files.",
    inputSchema: z.object(input),
    execute: async ({ project_id, phase_id }) => {
        const data = await loadPhaseReviewContext(await createClient(), project_id, phase_id);
        if (data.phase.status !== "active") throw new Error("進行中のフェーズを選んでください。");
        return { phase_id, ...data.context };
    },
});

export const proposePhaseTransition = tool({
    description: "Draft a phase review outcome for explicit approval. Advance uses the next planned phase. Extend keeps the current phase. Consolidate inserts a single follow-up before the next planned phase. Redirect revises upcoming phases before activating the first approved plan. Complete project ends the project. This tool writes nothing.",
    inputSchema: z.object({
        ...input,
        reason: z.string().trim().min(1).max(1200),
        choice: phaseReviewChoiceSchema,
    }),
    execute: async ({ project_id, phase_id, choice, reason }) => {
        const roadmap = await loadRoadmap(await createClient(), project_id);
        if (roadmap.status !== "active" || !roadmap.phases.some(phase => phase.id === phase_id && phase.status === "active")) {
            throw new Error("進行中のフェーズを選んでください。");
        }
        const problem = validateReviewChoice(choice, roadmap.phases);
        if (problem) throw new Error(problem);
        return {
            projectId: project_id,
            phaseId: phase_id,
            version: roadmap.roadmap_version,
            choice,
            reason,
            upcoming: Object.fromEntries(roadmap.phases.filter(phase => phase.status === "upcoming").map(phase => [phase.id, phase.title])),
        };
    },
});
