"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createActionClient } from "@/utils/supabase/actions";
import { requireUser } from "@/utils/supabase/server";
import { loadRoadmap } from "@/lib/phases/data";
import { scoredEntries, phaseDraftSchema, initialPhaseDraftsSchema, roadmapOperationSchema, roadmapOperationsProblem, roadmapRequestSchema } from "@/lib/phases/roadmap";
import { roadmapError } from "@/lib/phases/errors";
import { draftsApproved, scoreDrafts, scoreItemSchema, type ScoreResult } from "@/lib/phases/score-drafts";
import { remainingRuns } from "@/lib/phases/usage";
import type { RoadmapOperation } from "@/lib/phases/types";

const initialRequest = roadmapRequestSchema.extend({ phases: initialPhaseDraftsSchema, approvals: z.array(z.string()).max(3).default([]) });
const notApproved = { ok: false as const, notApproved: true as const, message: "先にAIでフェーズの内容を確認してください。内容を変えた場合はもう一度確認が必要です。" };

const scoreRequest = z.object({ projectId: z.string().uuid(), items: z.array(scoreItemSchema).min(1).max(3) });

/** Scores phase drafts (a score run is consumed). Drafts that reach 70 get an approval token. */
export async function scorePhaseDrafts(raw: unknown): Promise<ScoreResult> {
    const parsed = scoreRequest.safeParse(raw);
    if (!parsed.success) return { ok: false, message: "フェーズ名と到達目標を入力してください。" };
    const supabase = await createActionClient();
    const user = await requireUser(supabase);
    try {
        return await scoreDrafts(supabase, user.id, parsed.data.projectId, parsed.data.items);
    } catch (error) {
        console.error("[phase score]", error instanceof Error ? error.message : error);
        return { ok: false, message: "AIで確認できませんでした。時間をおいてもう一度お試しください。" };
    }
}

/** Runs left today for the phase AI checks. */
export async function phaseAiRunsLeft(raw: unknown) {
    const parsed = z.object({ projectId: z.string().uuid() }).safeParse(raw);
    if (!parsed.success) return { score: 0, judge: 0 };
    const supabase = await createActionClient();
    await requireUser(supabase);
    const [score, judge] = await Promise.all([remainingRuns(supabase, parsed.data.projectId, "score"), remainingRuns(supabase, parsed.data.projectId, "judge")]);
    return { score, judge };
}

export async function createInitialRoadmap(raw: unknown) {
    const request = initialRequest.safeParse(raw);
    if (!request.success) return { ok: false as const, message: "1〜3件のフェーズ名と到達目標を確認してください。" };
    const { projectId, version, requestId, phases, approvals } = request.data;
    const supabase = await createActionClient();
    const user = await requireUser(supabase);
    if (approvals.length !== phases.length || !draftsApproved(user.id, projectId, phases.map((draft, index) => ({ op: `initial:${index}`, draft, token: approvals[index] })))) return notApproved;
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
    /** one token per add / edit, in the order of operations then phases */
    approvals: z.array(z.string()).max(100).default([]),
});

export async function applyAiRoadmapChange(raw: unknown) {
    const parsed = aiRequest.safeParse(raw);
    if (!parsed.success) return { ok: false as const, message: "フェーズの提案内容を確認してください。" };
    const { projectId, version, requestId, mode, phases, operations, boundaryId, approvals } = parsed.data;
    const supabase = await createActionClient();
    const user = await requireUser(supabase);
    const entries = scoredEntries([...operations, ...phases.map(draft => ({ kind: "add" as const, draft }))] as RoadmapOperation[]);
    if (entries.length !== approvals.length || !draftsApproved(user.id, projectId, entries.map((entry, index) => ({ ...entry, token: approvals[index] })))) return notApproved;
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

const manualRequest = roadmapRequestSchema.extend({ operation: roadmapOperationSchema, approval: z.string().optional() });

export async function applyManualRoadmapChange(raw: unknown) {
    const request = manualRequest.safeParse(raw);
    if (!request.success) return { ok: false as const, message: "フェーズの入力内容を確認してください。" };
    const { projectId, version, requestId, operation, approval } = request.data;
    const supabase = await createActionClient();
    const user = await requireUser(supabase);
    const entries = scoredEntries([operation]);
    if (!draftsApproved(user.id, projectId, entries.map(entry => ({ ...entry, token: approval })))) return notApproved;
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
