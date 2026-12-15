"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { createActionClient } from "@/utils/supabase/actions";
import { requireUser } from "@/utils/supabase/server";
import { loadProjectPhase } from "@/lib/phases/data";
import { roadmapError } from "@/lib/phases/errors";
import { phaseReflectionSchema, phaseReviewChoiceSchema, phaseReviewOperations, phaseReviewRequestSchema, readPhaseReflection } from "@/lib/phases/review";
import { loadPhaseReviewContext, loadTreeOutline, persistPhaseSummary } from "@/lib/phases/summary";
import { signApproval, transitionSubjectHash, verifyApproval } from "@/lib/phases/approval-token";
import { runTransitionJudge } from "@/lib/phases/transition-judge/run";
import { consumeRun, remainingRuns } from "@/lib/phases/usage";
import { validateReviewChoice } from "@/lib/phases/review";
import { loadRoadmap } from "@/lib/phases/data";

const reflectionRequest = phaseReviewRequestSchema.extend({ reflection: phaseReflectionSchema });
const transitionRequest = phaseReviewRequestSchema.extend({ choice: phaseReviewChoiceSchema, approval: z.string().optional() });
const judgeRequest = phaseReviewRequestSchema.extend({ choice: phaseReviewChoiceSchema, reflection: phaseReflectionSchema });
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

/** Saves the reflection, asks the AI judge about the chosen way forward and signs an approval when accepted. */
export async function judgePhaseTransition(raw: unknown) {
    const parsed = judgeRequest.safeParse(raw);
    if (!parsed.success) return invalid;
    const { projectId, phaseId, version, requestId, reflection, choice } = parsed.data;
    const supabase = await createActionClient();
    const user = await requireUser(supabase);
    const left = await remainingRuns(supabase, projectId, "judge");
    if (left <= 0) return { ...roadmapError("phase_ai_limit_reached"), remaining: 0 };

    const roadmap = await loadRoadmap(supabase, projectId);
    const problem = roadmap.status !== "active" || !roadmap.phases.some(phase => phase.id === phaseId && phase.status === "active")
        ? "進行中のフェーズを選んでください。" : validateReviewChoice(choice, roadmap.phases);
    if (problem) return { ok: false as const, message: problem, remaining: left };

    // the reflection is part of the judged evidence, so it is saved first (and bound into the approval)
    const saved = await supabase.rpc("phase_save_reflection", {
        p_project_id: projectId, p_phase_id: phaseId, p_expected_roadmap_version: version, p_request_id: requestId, p_reflection: reflection,
    });
    if (saved.error) return { ...roadmapError(saved.error.message), remaining: left };
    const newVersion = saved.data.roadmap_version as number;

    const [review, tree] = await Promise.all([loadPhaseReviewContext(supabase, projectId, phaseId), loadTreeOutline(supabase, projectId, phaseId)]);
    const run = await runTransitionJudge({
        dream: review.context.dream,
        phase: { title: review.context.title, objective: review.context.objective, completion_criteria: review.context.completion_criteria },
        tree,
        records: review.context.recent_records.map(record => ({ task: record.task, focus_seconds: record.focus_seconds, reflection: record.reflection, earlier_ai_analysis: record.earlier_ai_analysis })),
        feedback: review.context.reflection,
        preference: choice,
        upcoming: roadmap.phases.filter(phase => phase.status === "upcoming").map(phase => ({ title: phase.title, objective: phase.objective })),
    });
    if (!run.ok) return { ok: false as const, message: run.message, remaining: left, version: newVersion };

    const remaining = await consumeRun(supabase, projectId, "judge");
    if (remaining === null) return { ...roadmapError("phase_ai_limit_reached"), remaining: 0 };

    const approval = run.judgement.accepted
        ? signApproval({ projectId, userId: user.id, kind: "transition", subjectHash: transitionSubjectHash(phaseId, choice, review.context.reflection) })
        : null;
    return { ok: true as const, judgement: run.judgement, approval, remaining, version: newVersion };
}

export async function approvePhaseTransition(raw: unknown) {
    const parsed = transitionRequest.safeParse(raw);
    if (!parsed.success) return invalid;
    const { projectId, phaseId, version, requestId, choice, approval } = parsed.data;
    const supabase = await createActionClient();
    const user = await requireUser(supabase);
    const phase = await loadProjectPhase(supabase, projectId, phaseId);
    if (!phase) return roadmapError("project_not_found");
    if (!verifyApproval(approval, { projectId, userId: user.id, kind: "transition", subjectHash: transitionSubjectHash(phaseId, choice, readPhaseReflection(phase.reflection)) })) {
        return { ok: false as const, message: "先にAIに判定してもらってください。内容を変えた場合はもう一度判定が必要です。" };
    }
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
