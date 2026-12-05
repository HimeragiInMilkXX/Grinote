import { TIMER_CONFIG, normalizeTimerConfig } from "./config";
import { TIMER_MODES, type TimerChoice, type TimerMode } from "./types";
import type { DurationObject } from "@/types/global";

/**
 * Suggested timer per task (MVP 8.6). The model suggests one the first time the picker opens
 * for a task; it is saved in `nodes.suggested_timer` with a `basis` (hash of the task fields it
 * was made from), so later visits reuse it without an API call until the task is edited.
 * When the model fails, `ruleTimerSuggestion` is shown instead and nothing is saved.
 */

export interface TimerSuggestion {
    mode: TimerMode;
    /** flowtime only */
    flowSuggestMin?: number;
    /** short Japanese reason shown in the picker */
    reason: string;
    source: "ai" | "rule";
    model?: string;
    basis: string;
}

export interface SuggestionTaskInput {
    task_name: string;
    description?: string | null;
    time_limit: DurationObject;
    isLoop?: boolean | null;
}

export const SUGGESTION_REASON_MAX = 120;

export const taskMinutes = ( t: DurationObject ) => {

    const total = ( Number( t?.hours ) || 0 ) * 60 + ( Number( t?.minutes ) || 0 ) + ( Number( t?.seconds ) || 0 ) / 60;
    return Number.isFinite( total ) ? total : 0;

};

/** Stable hash of the fields a suggestion depends on (djb2, base 36). */
export function timerSuggestionBasis( task: SuggestionTaskInput ): string {

    const text = JSON.stringify( [ task.task_name.trim(), ( task.description ?? "" ).trim(), Math.round( taskMinutes( task.time_limit ) ), !!task.isLoop ] );

    let hash = 5381;
    for( let i = 0; i < text.length; i++ ) hash = ( ( hash << 5 ) + hash + text.charCodeAt( i ) ) | 0;

    return ( hash >>> 0 ).toString( 36 );

}

/** Rule fallback from the session length. */
export function ruleTimerSuggestion( task: SuggestionTaskInput ): TimerSuggestion {

    const minutes = taskMinutes( task.time_limit );
    const basis = timerSuggestionBasis( task );

    if( minutes <= 0 ) return { mode: "flowtime", flowSuggestMin: TIMER_CONFIG.flowtime.defaultSuggestMin, reason: "時間の目安がないので、自分のペースで進められるフロータイムがおすすめです。", source: "rule", basis };
    if( minutes <= 15 ) return { mode: "flowtime", flowSuggestMin: 25, reason: `目安が${Math.round( minutes )}分と短いので、区切らずに終えられるフロータイムがおすすめです。`, source: "rule", basis };
    if( minutes <= 35 ) return { mode: "pomodoro", reason: `目安が${Math.round( minutes )}分なので、25分集中のポモドーロ1〜2回で終わる長さです。`, source: "rule", basis };
    if( minutes <= 75 ) return { mode: "deep", reason: `目安が${Math.round( minutes )}分なので、50分の深い集中が合います。`, source: "rule", basis };

    return { mode: "flowtime", flowSuggestMin: 90, reason: "長い作業なので、流れを切らないフロータイム（90分ごとに休憩の提案）がおすすめです。", source: "rule", basis };

}

/** A stored suggestion, if it is valid and still matches the task. */
export function storedTimerSuggestion( raw: unknown, basis: string ): TimerSuggestion | null {

    if( !raw || typeof raw !== "object" ) return null;

    const r = raw as Record<string, unknown>;
    if( r.basis !== basis ) return null;
    if( typeof r.mode !== "string" || !( TIMER_MODES as readonly string[] ).includes( r.mode ) ) return null;
    if( typeof r.reason !== "string" ) return null;

    const mode = r.mode as TimerMode;

    return {
        mode,
        ...( mode === "flowtime" ? { flowSuggestMin: normalizeTimerConfig( "flowtime", { flowSuggestMin: Number( r.flowSuggestMin ) } ).flowSuggestMin } : {} ),
        reason: r.reason.slice( 0, SUGGESTION_REASON_MAX ),
        source: "ai",
        model: typeof r.model === "string" ? r.model : undefined,
        basis,
    };

}

/** The picker choice for a suggestion. */
export const suggestionToChoice = ( s: Pick<TimerSuggestion, "mode" | "flowSuggestMin"> ): TimerChoice =>
    s.mode === "flowtime" ? { mode: "flowtime", config: normalizeTimerConfig( "flowtime", { flowSuggestMin: s.flowSuggestMin } ) } : { mode: s.mode };
