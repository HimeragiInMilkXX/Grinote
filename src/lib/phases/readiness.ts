import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export async function refreshPhaseReview(supabase: SupabaseClient, projectId: string, phaseId: string) {
    const { error } = await supabase.rpc("phase_review_signal", {
        p_project_id: projectId, p_phase_id: phaseId, p_dismiss: false,
    });
    if (error && !["phase_not_active", "project_not_active"].includes(error.message)) {
        console.error("[phase] refresh readiness", error.message);
    }
}
