import { tool } from "ai";
import { z } from "zod";
import { loadPhaseReviewContext } from "@/lib/phases/summary";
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
