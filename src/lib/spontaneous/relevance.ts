/**
 * Goal-relevance check of a 単発タスク (MVP 8.8): does the task plausibly serve the project's final
 * goal? Asked before starting (`phase: "precheck"`) and again at the report (`phase: "report"`,
 * used for an empty report; a written report gets the same verdict from the analysis itself).
 *
 * The model may ask clarifying questions for at most MAX_PRECHECK_ROUNDS rounds; after that it must
 * decide. Pure: the model call is in run.ts.
 */

import { z } from "zod";

export const MAX_PRECHECK_ROUNDS = 2;
export const MAX_RELEVANCE_QUESTIONS = 2;
export const QUESTION_MAX_CHARS = 200;
export const REASON_MAX_CHARS = 300;

export type RelevancePhase = "precheck" | "report";

/** What is stored as `task_journals.goal_relevance`. */
export interface GoalRelevance {
    relevant: boolean;
    reason: string;
    model: string;
    at: string;
    phase: RelevancePhase;
}

export const modelRelevanceSchema = z.object( {
    decision: z.enum( [ "relevant", "irrelevant", "clarify" ] ).describe( "relevant: the task plausibly serves the project's final goal. irrelevant: it clearly does not. clarify: ask first (only when allowed)." ),
    clarifying_questions: z.array( z.string() ).describe( `1-${MAX_RELEVANCE_QUESTIONS} short Japanese questions when decision is clarify, otherwise an empty array.` ),
    reason: z.string().describe( "One or two short Japanese sentences explaining the decision to the user." ),
} );

export type RelevanceResult =
    | { kind: "clarify"; questions: string[]; reason: string }
    | { kind: "verdict"; relevant: boolean; reason: string }
    | { kind: "invalid"; reason: string };

const DEFAULT_REASON = { relevant: "プロジェクトの目標につながるタスクです。", irrelevant: "プロジェクトの目標との関連が見つかりませんでした。" } as const;

const cut = ( text: string, max: number ) => text.trim().slice( 0, max );

/**
 * Checks the model's answer. `canClarify` false (no rounds left): a clarify answer is invalid
 * (the caller retries with a reminder), so the user always ends up with a real verdict.
 */
export function normalizeRelevance( raw: unknown, opts: { canClarify: boolean } ): RelevanceResult {

    const parsed = modelRelevanceSchema.safeParse( raw );
    if( !parsed.success ) return { kind: "invalid", reason: "the JSON did not match the schema" };

    const { decision } = parsed.data;
    const reason = cut( parsed.data.reason, REASON_MAX_CHARS );

    if( decision === "clarify" ) {

        if( !opts.canClarify ) return { kind: "invalid", reason: "you must decide now: relevant or irrelevant, not clarify" };

        const questions = parsed.data.clarifying_questions.map( q => cut( q, QUESTION_MAX_CHARS ) ).filter( Boolean ).slice( 0, MAX_RELEVANCE_QUESTIONS );
        if( questions.length === 0 ) return { kind: "invalid", reason: "decision clarify needs at least one question" };

        return { kind: "clarify", questions, reason };

    }

    const relevant = decision === "relevant";

    return { kind: "verdict", relevant, reason: reason || DEFAULT_REASON[ relevant ? "relevant" : "irrelevant" ] };

}

/** Whether another clarifying round is allowed after `roundsDone` rounds. */
export const canClarifyMore = ( roundsDone: number ) => roundsDone < MAX_PRECHECK_ROUNDS;

/** Tolerant reader for `task_journals.goal_relevance` (null when it holds no verdict). */
export function asGoalRelevance( raw: unknown ): GoalRelevance | null {

    if( !raw || typeof raw !== "object" || Array.isArray( raw ) ) return null;

    const r = raw as Record<string, unknown>;
    if( typeof r.relevant !== "boolean" ) return null;

    return {
        relevant: r.relevant,
        reason: typeof r.reason === "string" ? r.reason : "",
        model: typeof r.model === "string" ? r.model : "",
        at: typeof r.at === "string" ? r.at : "",
        phase: r.phase === "precheck" ? "precheck" : "report",
    };

}
