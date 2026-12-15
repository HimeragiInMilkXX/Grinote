import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { draftSubjectHash, signApproval, verifyApproval } from "./approval-token";
import { loadRoadmap } from "./data";
import { roadmapError } from "./errors";
import { runPhaseRelevance } from "./relevance/run";
import type { PhaseScore } from "./relevance/schema";
import { consumeRun, remainingRuns } from "./usage";
import type { PhaseDraft, ProjectPhase } from "./types";

/** What gets scored: `op` identifies the write ("initial:0", "add", "edit:<phaseId>"). */
export const scoreItemSchema = z.object({
    op: z.string().min(1).max(60),
    draft: z.object({ title: z.string().max(400), objective: z.string().max(4000), description: z.string().max(4000), completion_criteria: z.string().max(4000) }).partial(),
});
export type ScoreItem = z.infer<typeof scoreItemSchema>;

export type ScoredItem = PhaseScore & { token: string | null };

export type ScoreResult =
    | { ok: true; items: ScoredItem[]; remaining: number }
    | { ok: false; message: string; remaining?: number };

export function mergeWithExisting( item: ScoreItem, phases: readonly ProjectPhase[] ): PhaseDraft {
    const existing = item.op.startsWith( "edit:" ) ? phases.find( phase => phase.id === item.op.slice( 5 ) ) : undefined;
    return {
        title: item.draft.title ?? existing?.title ?? "",
        objective: item.draft.objective ?? existing?.objective ?? "",
        description: item.draft.description ?? existing?.description ?? "",
        completion_criteria: item.draft.completion_criteria ?? existing?.completion_criteria ?? "",
    };
}

/** Scores drafts, consumes one score run on success and signs a token for each draft that passes. */
export async function scoreDrafts( supabase: SupabaseClient, userId: string, projectId: string, items: ScoreItem[] ): Promise<ScoreResult> {

    if( items.length < 1 || items.length > 3 ) return { ok: false, message: "確認するフェーズは1〜3件にしてください。" };

    const remaining = await remainingRuns( supabase, projectId, "score" );
    if( remaining <= 0 ) return { ...roadmapError( "phase_ai_limit_reached" ), remaining: 0 };

    const roadmap = await loadRoadmap( supabase, projectId );
    const drafts = items.map( item => mergeWithExisting( item, roadmap.phases ) );
    if( drafts.some( draft => !draft.title.trim() || !draft.objective.trim() ) ) return { ok: false, message: "フェーズ名と到達目標を入力してください。", remaining };

    const editing = items.find( item => item.op.startsWith( "edit:" ) );
    const run = await runPhaseRelevance( {
        dream: roadmap.final_goal,
        roadmap: roadmap.phases.map( ( { position, title, objective, status } ) => ( { position, title, objective, status } ) ),
        completedSummaries: roadmap.phases.filter( phase => phase.status === "completed" && phase.summary ).map( phase => ( { title: phase.title, summary: phase.summary } ) ),
        drafts,
        editingPosition: editing ? roadmap.phases.find( phase => phase.id === editing.op.slice( 5 ) )?.position : undefined,
    } );
    if( !run.ok ) return { ok: false, message: run.message, remaining };

    const left = await consumeRun( supabase, projectId, "score" );
    if( left === null ) return { ...roadmapError( "phase_ai_limit_reached" ), remaining: 0 };

    return {
        ok: true, remaining: left,
        items: run.scores.map( ( score, index ) => ( {
            ...score,
            token: score.passed ? signApproval( { projectId, userId, kind: "phase_draft", subjectHash: draftSubjectHash( items[ index ].op, items[ index ].draft ) } ) : null,
        } ) ),
    };

}

/** True when every draft carries a valid approval token for its exact content. */
export function draftsApproved( userId: string, projectId: string, entries: { op: string; draft: Partial<PhaseDraft>; token: unknown }[] ): boolean {
    return entries.every( entry => verifyApproval( entry.token, { projectId, userId, kind: "phase_draft", subjectHash: draftSubjectHash( entry.op, entry.draft ) } ) );
}
