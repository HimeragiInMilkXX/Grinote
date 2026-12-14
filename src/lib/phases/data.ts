import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProjectPhase, ProjectStatus } from "./types";
import { resolveViewedPhase, type PhaseOption } from "./roadmap";
import { projectBlockedMessage } from "./lifecycle";

export async function loadPhaseOptions(supabase: SupabaseClient, projectId: string): Promise<PhaseOption[]> {
    const { data, error } = await supabase.from("project_phases").select("id, title, position, status, review_ready_at, review_dismissed_at")
        .eq("project_id", projectId).order("position");
    if (error) throw new Error(error.message);
    return data as PhaseOption[];
}

export async function loadRoadmap(supabase: SupabaseClient, projectId: string) {
    const { data, error } = await supabase.from("projects")
        .select("status, final_goal, roadmap_version, expansion_prompts, project_phases(*)")
        .eq("id", projectId).single();
    if (error) throw new Error(error.message);
    const phases = (data.project_phases as ProjectPhase[]).sort((a, b) => a.position - b.position);
    return { ...data, status: data.status as ProjectStatus, phases };
}

export async function loadViewedPhase(supabase: SupabaseClient, projectId: string, requested: unknown) {
    const { data, error } = await supabase.from("project_phases").select("*")
        .eq("project_id", projectId).order("position");
    if (error) throw new Error(error.message);
    return resolveViewedPhase(data as ProjectPhase[], requested);
}

/** Owner visibility is enforced by RLS. A viewed phase never changes the project's active phase. */
export async function loadProjectPhase( supabase: SupabaseClient, projectId: string, viewedPhaseId?: string ): Promise<ProjectPhase | null> {

    const query = supabase.from( "project_phases" ).select( "*" ).eq( "project_id", projectId );
    const { data, error } = await ( viewedPhaseId ? query.eq( "id", viewedPhaseId ) : query.eq( "status", "active" ) ).maybeSingle();
    if( error ) throw new Error( error.message );
    return data as ProjectPhase | null;

}

export async function requireActivePhase( supabase: SupabaseClient, projectId: string ): Promise<ProjectPhase> {

    const [phase, { data, error }] = await Promise.all([
        loadProjectPhase(supabase, projectId),
        supabase.from("projects").select("status").eq("id", projectId).single(),
    ]);
    if (error) throw new Error("プロジェクトが見つかりません。");
    const status = data.status as ProjectStatus;
    if (status !== "active") throw new Error(projectBlockedMessage[status]);
    if( !phase ) throw new Error( "作業中のフェーズがありません。" );
    return phase;

}
