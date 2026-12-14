"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { roadmapRequestSchema } from "@/lib/phases/roadmap";
import { roadmapError } from "@/lib/phases/errors";
import { createActionClient } from "@/utils/supabase/actions";
import { requireUser } from "@/utils/supabase/server";

const statusRequest = roadmapRequestSchema.extend({ status: z.enum(["active", "paused", "completed", "archived"]) });
const dreamRequest = roadmapRequestSchema.extend({ dream: z.string().trim().min(1).max(4000) });

export async function updateProjectLifecycle(raw: unknown) {
    const parsed = statusRequest.safeParse(raw);
    if (!parsed.success) return roadmapError("invalid_project_status");
    const { projectId, version, requestId, status } = parsed.data;
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { data, error } = await supabase.rpc("project_set_status", {
        p_project_id: projectId, p_expected_roadmap_version: version, p_request_id: requestId, p_status: status,
    });
    if (error) return roadmapError(error.message);
    revalidatePath("/dashboard");
    revalidatePath(`/project/${projectId}`, "layout");
    return { ok: true as const, activePhaseId: data.active_phase_id as string | null };
}

export async function updateProjectDream(raw: unknown) {
    const parsed = dreamRequest.safeParse(raw);
    if (!parsed.success) return roadmapError("invalid_project_dream");
    const { projectId, version, requestId, dream } = parsed.data;
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { error } = await supabase.rpc("project_set_dream", {
        p_project_id: projectId, p_expected_roadmap_version: version, p_request_id: requestId, p_dream: dream,
    });
    if (error) return roadmapError(error.message);
    revalidatePath("/dashboard");
    revalidatePath(`/project/${projectId}`, "layout");
    return { ok: true as const };
}
