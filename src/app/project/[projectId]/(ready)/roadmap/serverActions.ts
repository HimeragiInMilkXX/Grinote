"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createActionClient } from "@/utils/supabase/actions";
import { requireUser } from "@/utils/supabase/server";
import { loadRoadmap } from "@/lib/phases/data";
import { phaseDraftSchema, initialPhaseDraftsSchema, roadmapOperationSchema, roadmapOperationsProblem, roadmapRequestSchema } from "@/lib/phases/roadmap";
import { roadmapError } from "@/lib/phases/errors";

const initialRequest = roadmapRequestSchema.extend({ phases: initialPhaseDraftsSchema });

export async function createInitialRoadmap(raw: unknown) {
    const request = initialRequest.safeParse(raw);
    if (!request.success) return { ok: false as const, message: "1〜3件のフェーズ名と到達目標を確認してください。" };
    const { projectId, version, requestId, phases } = request.data;
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { data, error } = await supabase.rpc("roadmap_create_initial", {
        p_project_id: projectId, p_expected_roadmap_version: version, p_request_id: requestId, p_phases: phases,
    });
    if (error) return roadmapError(error.message);
    revalidatePath(`/project/${projectId}`, "layout");
    return { ok: true as const, phaseId: data.phase_id as string };
}

export async function activateNextPhase(raw: unknown) {
    const request = roadmapRequestSchema.safeParse(raw);
    if (!request.success) return { ok: false as const, message: "ロードマップを読み込み直してください。" };
    const { projectId, version, requestId } = request.data;
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { error } = await supabase.rpc("phase_activate", { p_project_id: projectId, p_expected_roadmap_version: version, p_request_id: requestId });
    if (error) return roadmapError(error.message);
    revalidatePath(`/project/${projectId}`, "layout");
    return { ok: true as const };
}

const aiRequest = roadmapRequestSchema.extend({
    mode: z.enum(["expansion", "modify"]), phases: z.array(phaseDraftSchema).max(3),
    operations: z.array(roadmapOperationSchema).max(97), boundaryId: z.string().uuid().nullable(),
});

export async function applyAiRoadmapChange(raw: unknown) {
    const parsed = aiRequest.safeParse(raw);
    if (!parsed.success) return { ok: false as const, message: "フェーズの提案内容を確認してください。" };
    const { projectId, version, requestId, mode, phases, operations, boundaryId } = parsed.data;
    const supabase = await createActionClient();
    await requireUser(supabase);
    const roadmap = await loadRoadmap(supabase, projectId);
    // At newer versions the RPC can return an exact replay of an already committed request.
    if (roadmap.roadmap_version === version) {
        const problem = roadmapOperationsProblem(mode, phases, operations, roadmap.phases);
        if (problem) return { ok: false as const, message: problem };
    }
    const { error } = await supabase.rpc("roadmap_apply", {
        p_project_id: projectId, p_expected_roadmap_version: version, p_request_id: requestId,
        p_context: mode === "modify" ? "ai_modify" : "ai_expansion", p_boundary_phase_id: boundaryId,
        p_ops: [...operations, ...phases.map(draft => ({ kind: "add", draft }))],
    });
    if (error) return roadmapError(error.message);
    revalidatePath(`/project/${projectId}`, "layout");
    return { ok: true as const };
}

const expansionPromptRequest = z.object({
    projectId: z.string().uuid(), phaseId: z.string().uuid(), boundaryId: z.string().uuid(),
    source: z.enum(["activation", "review"]), action: z.enum(["open", "dismiss"]),
});

export async function setExpansionPrompt(raw: unknown) {
    const parsed = expansionPromptRequest.safeParse(raw);
    if (!parsed.success) return roadmapError("obsolete_expansion_invitation");
    const { projectId, phaseId, boundaryId, source, action } = parsed.data;
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { error } = await supabase.rpc("phase_expansion_prompt", {
        p_project_id: projectId, p_phase_id: phaseId, p_boundary_phase_id: boundaryId, p_source: source, p_action: action,
    });
    if (error) return roadmapError(error.message);
    revalidatePath(`/project/${projectId}`, "layout");
    return { ok: true as const };
}

const manualRequest = roadmapRequestSchema.extend({ operation: roadmapOperationSchema });

export async function applyManualRoadmapChange(raw: unknown) {
    const request = manualRequest.safeParse(raw);
    if (!request.success) return { ok: false as const, message: "フェーズの入力内容を確認してください。" };
    const { projectId, version, requestId, operation } = request.data;
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { error } = await supabase.rpc("roadmap_apply", {
        p_project_id: projectId,
        p_expected_roadmap_version: version,
        p_request_id: requestId,
        p_ops: [operation],
        p_context: "manual",
    });

    if (error) return roadmapError(error.message);
    revalidatePath(`/project/${projectId}`, "layout");
    return { ok: true as const };
}
