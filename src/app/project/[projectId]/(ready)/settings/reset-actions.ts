"use server";

import { purgeResetEvidenceFolder } from "@/lib/journey/evidence-db";
import { createActionClient } from "@/utils/supabase/actions";
import { requireUser } from "@/utils/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const uuid = z.string().uuid();
const selection = z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("full") }),
    z.object({ mode: z.literal("phase"), phaseId: uuid }),
]);
const previewSchema = z.object({
    record_count: z.number().int().nonnegative(),
    task_xp: z.number().nonnegative(),
    unattributed_count: z.number().int().nonnegative(),
    phase_count: z.number().int().nonnegative(),
    roadmap_version: z.number().int().nonnegative(),
});
const request = z.object({
    selected: selection,
    confirmedName: z.string().trim().min(1),
    preview: previewSchema,
    requestId: uuid,
});
export type ResetSelection = z.input<typeof selection>;
export type ResetPreview = z.infer<typeof previewSchema>;

function resetError(code: string) {
    const messages: Record<string, string> = {
        project_active_task: "タスクを終了してレポートを提出してからリセットしてください。",
        project_not_found: "プロジェクトが見つかりません。",
        reset_phase_not_found: "進行中または完了したフェーズを選んでください。",
        reset_name_mismatch: "入力したプロジェクト名を確認してください。",
        reset_legacy_xp: "キャラクターへのXP付与先を確認できない旧記録があるため、このフェーズからはリセットできません。",
        reset_preview_changed: "対象の記録が変わりました。リセットの内容を表示し直してください。",
        roadmap_version_conflict: "ロードマップが更新されました。リセットの内容を表示し直してください。",
    };
    return messages[code] ?? "リセットを処理できませんでした。時間をおいて再度お試しください。";
}

export async function previewProjectReset(projectId: string, input: ResetSelection) {
    const parsed = selection.safeParse(input);
    if (!uuid.safeParse(projectId).success || !parsed.success) return { ok: false as const, message: resetError("reset_phase_not_found") };
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { data, error } = await supabase.rpc("project_reset_preview", {
        p_project_id: projectId, p_mode: parsed.data.mode,
        p_phase_id: parsed.data.mode === "phase" ? parsed.data.phaseId : null,
    });
    if (error) return { ok: false as const, message: resetError(error.message) };
    const preview = previewSchema.safeParse(data);
    return preview.success ? { ok: true as const, preview: preview.data } : { ok: false as const, message: resetError("") };
}

async function cleanQueuedEvidence(supabase: SupabaseClient, userId: string, projectId: string) {
    const args = { p_project_id: projectId };
    const pending = await supabase.rpc("pending_reset_evidence", args);
    if (pending.error) return true;
    if (!pending.data?.length) return false;
    for (const item of pending.data as { record_id: string }[]) {
        if (!/^\d+$/.test(item.record_id)) continue;
        try {
            await purgeResetEvidenceFolder(supabase, `${userId}/${projectId}/${item.record_id}`);
            await supabase.rpc("finish_reset_evidence", { ...args, p_record_id: item.record_id });
        } catch {
            // The queue row is retained for retry after any storage failure.
        }
    }
    const remaining = await supabase.rpc("pending_reset_evidence", args);
    return Boolean(remaining.error || remaining.data?.length);
}

export async function retryProjectResetEvidence(projectId: string) {
    if (!uuid.safeParse(projectId).success) return { pending: true };
    const supabase = await createActionClient();
    const user = await requireUser(supabase);
    const pending = await cleanQueuedEvidence(supabase, user.id, projectId).catch(() => true);
    return { pending };
}

export async function resetProject(projectId: string, input: z.input<typeof request>) {
    const parsed = request.safeParse(input);
    if (!uuid.safeParse(projectId).success || !parsed.success) return { ok: false as const, message: resetError("reset_name_mismatch") };
    const { selected, confirmedName, preview, requestId } = parsed.data;
    const supabase = await createActionClient();
    const user = await requireUser(supabase);
    const { error } = await supabase.rpc("project_reset", {
        p_project_id: projectId, p_mode: selected.mode, p_phase_id: selected.mode === "phase" ? selected.phaseId : null,
        p_confirm_name: confirmedName, p_expected_roadmap_version: preview.roadmap_version,
        p_expected_record_count: preview.record_count, p_request_id: requestId,
    });
    if (error) return { ok: false as const, message: resetError(error.message) };
    revalidatePath(`/project/${projectId}`, "layout");
    revalidatePath("/calendar");
    revalidatePath("/dashboard");
    const cleanupPending = await cleanQueuedEvidence(supabase, user.id, projectId).catch(() => true);
    return { ok: true as const, cleanupPending };
}
