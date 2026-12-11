/**
 * ミニツール (MVP 8.9): what a task's counter / calculator / mini timer recorded.
 * Stored in `record_mini_tools` (not in `records`: its `updated_at` guards the work timer).
 * It is context for the report analysis and the journey, never a reward input.
 */

import { COUNTER_MAX, TIMER_RUNS_MAX } from "./config";

export interface MiniTimerRun {
    mode: "up" | "down";
    /** the countdown that was set (0 for a count-up) */
    set_ms: number;
    /** how long it actually ran */
    elapsed_ms: number;
    /** a countdown that reached 0 */
    finished: boolean;
}

export interface MiniToolsUsage {
    counter: number;
    calculator: { opens: number; calculations: number };
    timerRuns: MiniTimerRun[];
}

/** What `saveMiniToolsUsage` accepts: every part optional. */
export interface MiniToolsPatch {
    /** the new counter value (absolute) */
    counter?: number;
    /** added to the stored calculator figures */
    calculatorDelta?: { opens?: number; calculations?: number };
    /** one finished / reset run to append */
    timerRun?: MiniTimerRun;
}

export const emptyUsage = (): MiniToolsUsage => ( { counter: 0, calculator: { opens: 0, calculations: 0 }, timerRuns: [] } );

const isRecord = ( v: unknown ): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray( v );

/** An integer in [0, max]; anything that isn't a finite number becomes 0. */
const clampInt = ( v: unknown, max: number ) => {
    const n = Number( v );
    return Number.isFinite( n ) ? Math.min( max, Math.max( 0, Math.trunc( n ) ) ) : 0;
};

export const clampCounter = ( v: unknown ) => clampInt( v, COUNTER_MAX );

const COUNT_MAX = 1_000_000;
const MS_MAX = 100 * 3600 * 1000;

/** One run, repaired (null when it isn't one). */
export function asTimerRun( raw: unknown ): MiniTimerRun | null {

    if( !isRecord( raw ) ) return null;

    const mode = raw.mode === "down" ? "down" : raw.mode === "up" ? "up" : null;
    if( !mode ) return null;

    const elapsed = clampInt( raw.elapsed_ms, MS_MAX );
    const set = mode === "down" ? clampInt( raw.set_ms, MS_MAX ) : 0;

    return { mode, set_ms: set, elapsed_ms: elapsed, finished: mode === "down" && raw.finished === true };

}

/** Append a run (kept only when it ran for some time); only the latest `TIMER_RUNS_MAX` stay. */
export function appendTimerRun( runs: readonly MiniTimerRun[], run: MiniTimerRun ): MiniTimerRun[] {

    const clean = asTimerRun( run );
    const next = clean && clean.elapsed_ms > 0 ? [ ...runs, clean ] : [ ...runs ];

    return next.slice( -TIMER_RUNS_MAX );

}

/** Tolerant reader for a `record_mini_tools` row (or null → nothing recorded). */
export function asMiniToolsUsage( raw: unknown ): MiniToolsUsage {

    if( !isRecord( raw ) ) return emptyUsage();

    const calc = isRecord( raw.calculator ) ? raw.calculator : {};
    const runs = Array.isArray( raw.timer_runs ) ? raw.timer_runs : Array.isArray( raw.timerRuns ) ? raw.timerRuns : [];

    return {
        counter: clampCounter( raw.counter ),
        calculator: { opens: clampInt( calc.opens, COUNT_MAX ), calculations: clampInt( calc.calculations, COUNT_MAX ) },
        timerRuns: runs.map( asTimerRun ).filter( ( r ): r is MiniTimerRun => r !== null ).slice( -TIMER_RUNS_MAX ),
    };

}

/** The stored usage after a patch (pure; the server applies it to the row it just read). */
export function applyPatch( usage: MiniToolsUsage, patch: MiniToolsPatch ): MiniToolsUsage {

    const d = patch.calculatorDelta;

    return {
        counter: patch.counter === undefined ? usage.counter : clampCounter( patch.counter ),
        calculator: {
            opens: Math.min( COUNT_MAX, usage.calculator.opens + clampInt( d?.opens, COUNT_MAX ) ),
            calculations: Math.min( COUNT_MAX, usage.calculator.calculations + clampInt( d?.calculations, COUNT_MAX ) ),
        },
        timerRuns: patch.timerRun ? appendTimerRun( usage.timerRuns, patch.timerRun ) : usage.timerRuns,
    };

}

/** Anything worth showing or telling the AI. */
export const hasMiniToolsUsage = ( u: MiniToolsUsage | null | undefined ): u is MiniToolsUsage =>
    !!u && ( u.counter > 0 || u.calculator.opens > 0 || u.calculator.calculations > 0 || u.timerRuns.length > 0 );
