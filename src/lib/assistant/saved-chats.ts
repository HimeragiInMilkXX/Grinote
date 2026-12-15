"use server";

import { z } from "zod";
import { createActionClient } from "@/utils/supabase/actions";
import { requireUser } from "@/utils/supabase/server";
import { roadmapError } from "@/lib/phases/errors";

const MAX_BYTES = 2 * 1024 * 1024;

export type SavedChatSummary = { id: string; title: string; projectId: string | null; projectName: string; createdAt: string };

const saveRequest = z.object({
    projectId: z.string().uuid(),
    title: z.string().trim().min(1, "名前を入力してください。").max(40, "名前は40文字以内で入力してください。"),
    messages: z.array(z.object({ id: z.string(), role: z.enum(["user", "assistant", "system"]), parts: z.array(z.object({ type: z.string() }).passthrough()) }).passthrough()).min(1).max(500),
});

const idRequest = z.object({ id: z.string().uuid() });

export async function listSavedChats(): Promise<SavedChatSummary[]> {
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { data, error } = await supabase.from("saved_chats").select("id, title, project_id, project_name, created_at").order("created_at", { ascending: false });
    if (error) return [];
    return data.map(row => ({ id: row.id, title: row.title, projectId: row.project_id, projectName: row.project_name, createdAt: row.created_at }));
}

export async function saveChat(raw: unknown) {
    const parsed = saveRequest.safeParse(raw);
    if (!parsed.success) return { ok: false as const, message: parsed.error.issues[0]?.message ?? "チャットを保存できませんでした。" };
    const { projectId, title, messages } = parsed.data;
    if (Buffer.byteLength(JSON.stringify(messages)) > MAX_BYTES) return { ok: false as const, message: "チャットが大きすぎて保存できません（2MBまで）。" };
    const supabase = await createActionClient();
    const user = await requireUser(supabase);
    const project = await supabase.from("projects").select("name").eq("id", projectId).single();
    if (project.error) return roadmapError("project_not_found");
    const { error } = await supabase.from("saved_chats").insert({ user_id: user.id, project_id: projectId, project_name: project.data.name, title, messages });
    if (error) return roadmapError(error.message.includes("saved_chats_limit_reached") ? "saved_chats_limit_reached" : error.message);
    return { ok: true as const };
}

export async function loadSavedChat(raw: unknown) {
    const parsed = idRequest.safeParse(raw);
    if (!parsed.success) return { ok: false as const, message: "チャットが見つかりません。" };
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { data, error } = await supabase.from("saved_chats").select("project_id, messages").eq("id", parsed.data.id).single();
    if (error) return { ok: false as const, message: "チャットが見つかりません。" };
    return { ok: true as const, projectId: data.project_id as string | null, messages: data.messages as unknown[] };
}

export async function deleteSavedChat(raw: unknown) {
    const parsed = idRequest.safeParse(raw);
    if (!parsed.success) return { ok: false as const, message: "チャットが見つかりません。" };
    const supabase = await createActionClient();
    await requireUser(supabase);
    const { error } = await supabase.from("saved_chats").delete().eq("id", parsed.data.id);
    return error ? { ok: false as const, message: "削除できませんでした。" } : { ok: true as const };
}
