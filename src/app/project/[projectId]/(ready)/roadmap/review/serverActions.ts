"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { createActionClient } from "@/utils/supabase/actions";
import { requireUser } from "@/utils/supabase/server";
import { loadProjectPhase } from "@/lib/phases/data";
import { roadmapError } from "@/lib/phases/errors";
import { phaseReflectionSchema, phaseReviewChoiceSchema, phaseReviewOperations, phaseReviewRequestSchema, readPhaseReflection } from "@/lib/phases/review";
import { persistPhaseSummary } from "@/lib/phases/summary";

const reflectionRequest = phaseReviewRequestSchema.extend({ reflection: phaseReflectionSchema });
const transitionRequest = phaseReviewRequestSchema.extend({ choice: phaseReviewChoiceSchema });
const scope = z.object({ projectId: z.string().uuid(), phaseId: z.string().uuid() });
const invalid = { ok: false as const, message: "フェーズの入力内容を確認してください。" };

export async function savePhaseReflection(raw: unknown) {
    const parsed = reflectionRequest.safeParse(raw);
    if (!parsed.success) return invalid;
    const { projectId, phaseId, version, requestId, reflection } = parsed.data;
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { data, error } = await supabase.rpc("phase_save_reflection", {
        p_project_id: projectId, p_phase_id: phaseId, p_expected_roadmap_version: version,
        p_request_id: requestId, p_reflection: reflection,
    });
    return error ? roadmapError(error.message) : { ok: true as const, version: data.roadmap_version as number };
}

export async function dismissPhaseReview(raw: unknown) {
    const parsed = scope.safeParse(raw);
    if (!parsed.success) return invalid;
    const { projectId, phaseId } = parsed.data;
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { error } = await supabase.rpc("phase_review_signal", { p_project_id: projectId, p_phase_id: phaseId, p_dismiss: true });
    if (error) return roadmapError(error.message);
    revalidatePath(`/project/${projectId}`, "layout");
    return { ok: true as const };
}

export async function approvePhaseTransition(raw: unknown) {
    const parsed = transitionRequest.safeParse(raw);
    if (!parsed.success) return invalid;
    const { projectId, phaseId, version, requestId, choice } = parsed.data;
    const supabase = await createActionClient();
    await requireUser(supabase);
    const phase = await loadProjectPhase(supabase, projectId, phaseId);
    if (!phase) return roadmapError("project_not_found");
    const params = { p_project_id: projectId, p_phase_id: phaseId, p_expected_roadmap_version: version, p_request_id: requestId };
    const { data, error } = choice.outcome === "extend"
        ? await supabase.rpc("phase_extend", params)
        : await supabase.rpc("phase_transition", {
            ...params, p_outcome: choice.outcome, p_reflection: readPhaseReflection(phase.reflection), p_phase_ops: phaseReviewOperations(choice),
        });
    if (error) return roadmapError(error.message);
    revalidatePath(`/project/${projectId}`, "layout");
    if (choice.outcome !== "extend" && phase.summary_status !== "ready") {
        after(async () => {
            try {
                await persistPhaseSummary(supabase, projectId, phaseId);
                revalidatePath(`/project/${projectId}`, "layout");
            } catch (error) {
                console.warn("[phase summary] retry available", error instanceof Error ? error.name : "unknown");
            }
        });
    }
    return { ok: true as const, activePhaseId: data.active_phase_id as string | null };
}

export async function retryPhaseSummary(raw: unknown) {
    const parsed = scope.safeParse(raw);
    if (!parsed.success) return invalid;
    const { projectId, phaseId } = parsed.data;
    try {
        const supabase = await createActionClient();
        await requireUser(supabase);
        const ok = await persistPhaseSummary(supabase, projectId, phaseId);
        revalidatePath(`/project/${projectId}`, "layout");
        if (ok) return { ok: true as const };
    } catch (error) {
        console.warn("[phase summary] retry failed", error instanceof Error ? error.name : "unknown");
    }
    return { ok: false as const, message: "まとめを作成できませんでした。時間をおいて再試行できます。" };
}
