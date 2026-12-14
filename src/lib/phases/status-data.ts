import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { REWARD_DAY_TIMEZONE } from "@/lib/rewards/config";
import { pauseIntervalsFromEvents } from "@/lib/rewards/streaks";

export async function loadProjectPauses(supabase: SupabaseClient, projectId: string, now: Date) {
    const { data, error } = await supabase.from("project_status_events").select("status, created_at")
        .eq("project_id", projectId).lte("created_at", now.toISOString()).order("created_at").order("id");
    if (error) throw new Error(error.message);
    return pauseIntervalsFromEvents(data ?? [], REWARD_DAY_TIMEZONE);
}
