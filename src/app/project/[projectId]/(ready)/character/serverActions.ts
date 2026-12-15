"use server";

import { loadInventoryView, type InventoryView } from "@/lib/inventory/data";
import { createActionClient } from "@/utils/supabase/actions";
import { requireUser } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const character = z.object({ id: z.string().uuid(), version: z.number().int().min(0).max(2147483647) });
const operation = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("acquire"), active: character, catalogId: z.number().int().positive().safe(), name: z.string().trim().min(1).max(160) }),
    z.object({ kind: z.literal("switch"), active: character, target: character }),
    z.object({ kind: z.literal("transfer"), donor: character, recipient: character, amount: z.number().int().min(1).max(2147483647) }),
]);
const request = z.object({ projectId: z.string().uuid(), requestId: z.string().uuid(), operation });
export type CharacterOperation = z.input<typeof operation>;
type Result = { ok: true; view: InventoryView; transferred?: number } | { ok: false; message: string; view?: InventoryView };

export async function changeCharacterRoster(projectId: string, requestId: string, input: CharacterOperation): Promise<Result> {
    const parsed = request.safeParse({ projectId, requestId, operation: input });
    if (!parsed.success) return { ok: false, message: "入力内容を確認してください。" };
    const supabase = await createActionClient();
    const user = await requireUser(supabase);
    const op = parsed.data.operation;
    const base = { p_project_id: projectId, p_request_id: requestId };
    const result = await (op.kind === "acquire" ? supabase.rpc("character_acquire", {
        ...base, p_active_character_id: op.active.id, p_expected_active_version: op.active.version,
        p_catalog_id: op.catalogId, p_given_name: op.name,
    }) : op.kind === "switch" ? supabase.rpc("character_set_active", {
        ...base, p_active_character_id: op.active.id, p_expected_active_version: op.active.version,
        p_target_character_id: op.target.id, p_expected_target_version: op.target.version,
    }) : supabase.rpc("character_transfer_overflow", {
        ...base, p_donor_id: op.donor.id, p_expected_donor_version: op.donor.version,
        p_recipient_id: op.recipient.id, p_expected_recipient_version: op.recipient.version, p_amount: op.amount,
    }));

    if (result.error) {
        const code = result.error.message;
        if (code === "xp_conflict" || code === "character_slot_locked") {
            const view = await loadInventoryView(supabase, projectId, user.id).catch(() => undefined);
            return { ok: false, view, message: code === "xp_conflict"
                ? "キャラクターの状態が変わりました。内容を確認して、もう一度お試しください。"
                : "新しい仲間を迎える枠がまだありません。" };
        }
        const messages: Record<string, string> = {
            project_not_found: "プロジェクトが見つかりません。",
            character_not_found: "キャラクターが見つかりません。",
            project_active_task: "タスクを終了してレポートを提出してから切り替えてください。",
            invalid_character_transfer: "渡せる余剰XPと受け取り先を確認してください。",
        };
        return { ok: false, message: messages[code] ?? "キャラクターを更新できませんでした。もう一度お試しください。" };
    }

    revalidatePath(`/project/${projectId}`, "layout");
    const view = await loadInventoryView(supabase, projectId, user.id);
    return { ok: true, view, transferred: op.kind === "transfer" ? Number(result.data.amount) : undefined };
}
