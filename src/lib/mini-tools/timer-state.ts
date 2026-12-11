/**
 * The mini timer's state (MVP 8.9), kept in localStorage so it survives navigation and reload.
 * Timestamps are the source of truth (`anchor`); `react-timer-hook` only does the live ticking in
 * the provider and is rebuilt from this state, so a running timer carries on after a reload.
 *
 * - count-up (`up`): running → `anchor` is the epoch ms the count started from (now − elapsed).
 * - countdown (`down`): running → `anchor` is the epoch ms it reaches 0.
 * - idle / paused / finished → `elapsedMs` holds the time; `anchor` is null.
 */

import { TIMER_SET_MAX_MS } from "./config";
import type { MiniTimerRun } from "./schema";

export type MiniTimerMode = "up" | "down";
export type MiniTimerStatus = "idle" | "running" | "paused" | "finished";

export interface MiniTimerState {
    mode: MiniTimerMode;
    /** the countdown length (ms) */
    setMs: number;
    status: MiniTimerStatus;
    elapsedMs: number;
    anchor: number | null;
    /** a finished countdown nobody has looked at yet (the bubble / window flashes) */
    alerting: boolean;
}

export const DEFAULT_SET_MS = 5 * 60_000;

export const defaultTimerState = (): MiniTimerState => ( { mode: "down", setMs: DEFAULT_SET_MS, status: "idle", elapsedMs: 0, anchor: null, alerting: false } );

const clamp = ( n: number, min: number, max: number ) => Math.min( max, Math.max( min, n ) );

/** How long the timer has run at `now` (ms; a countdown never exceeds its length). */
export function elapsedAt( t: MiniTimerState, now: number ): number {

    if( t.status !== "running" || t.anchor === null ) return t.elapsedMs;

    return t.mode === "up"
        ? Math.max( 0, now - t.anchor )
        : clamp( t.setMs - ( t.anchor - now ), 0, t.setMs );

}

/** What a countdown still has to run (0 for a count-up). */
export const remainingAt = ( t: MiniTimerState, now: number ) => t.mode === "down" ? Math.max( 0, t.setMs - elapsedAt( t, now ) ) : 0;

/** The time the clock shows: remaining for a countdown, elapsed for a count-up. */
export const displayMsAt = ( t: MiniTimerState, now: number ) => t.mode === "down" ? remainingAt( t, now ) : elapsedAt( t, now );

/** A running countdown whose end has passed. */
export const isExpired = ( t: MiniTimerState, now: number ) => t.mode === "down" && t.status === "running" && t.anchor !== null && now >= t.anchor;

/** Idle or paused → running. A countdown with no time set, or a finished timer, can't start. */
export function startTimer( t: MiniTimerState, now: number ): MiniTimerState {

    if( t.status === "running" || t.status === "finished" ) return t;

    if( t.mode === "down" ) {
        if( t.setMs <= 0 ) return t;
        const elapsed = t.elapsedMs >= t.setMs ? 0 : t.elapsedMs;
        return { ...t, status: "running", elapsedMs: elapsed, anchor: now + ( t.setMs - elapsed ), alerting: false };
    }

    return { ...t, status: "running", anchor: now - t.elapsedMs, alerting: false };

}

export function pauseTimer( t: MiniTimerState, now: number ): MiniTimerState {

    if( t.status !== "running" ) return t;

    return { ...t, status: "paused", elapsedMs: elapsedAt( t, now ), anchor: null };

}

/** A countdown that reached 0. */
export function finishTimer( t: MiniTimerState ): MiniTimerState {

    if( t.mode !== "down" || t.status === "finished" ) return t;

    return { ...t, status: "finished", elapsedMs: t.setMs, anchor: null, alerting: true };

}

export const resetTimer = ( t: MiniTimerState ): MiniTimerState => ( { ...t, status: "idle", elapsedMs: 0, anchor: null, alerting: false } );

export const acknowledgeTimer = ( t: MiniTimerState ): MiniTimerState => t.alerting ? { ...t, alerting: false } : t;

/** Switching mode or the countdown length is only possible while the timer is idle. */
export function changeTimer( t: MiniTimerState, change: { mode?: MiniTimerMode; setMs?: number } ): MiniTimerState {

    if( t.status !== "idle" ) return t;

    return {
        ...t,
        mode: change.mode ?? t.mode,
        setMs: change.setMs === undefined ? t.setMs : clamp( Math.round( change.setMs / 1000 ) * 1000, 0, TIMER_SET_MAX_MS ),
    };

}

/** The run to log when the timer is reset or finishes (null when it never ran). */
export function runOf( t: MiniTimerState, now: number ): MiniTimerRun | null {

    const elapsed = Math.round( elapsedAt( t, now ) );
    if( t.status === "idle" || elapsed <= 0 ) return null;

    return {
        mode: t.mode,
        set_ms: t.mode === "down" ? t.setMs : 0,
        elapsed_ms: elapsed,
        finished: t.mode === "down" && t.status === "finished",
    };

}

const isRecord = ( v: unknown ): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray( v );

/** Tolerant reader for a stored timer (the default when it doesn't fit). */
export function asTimerState( raw: unknown ): MiniTimerState {

    if( !isRecord( raw ) ) return defaultTimerState();

    const mode: MiniTimerMode = raw.mode === "up" ? "up" : "down";
    const status: MiniTimerStatus = raw.status === "running" || raw.status === "paused" || raw.status === "finished" ? raw.status : "idle";
    const num = ( v: unknown ) => typeof v === "number" && Number.isFinite( v ) ? v : null;

    const setMs = clamp( num( raw.setMs ) ?? DEFAULT_SET_MS, 0, TIMER_SET_MAX_MS );
    const elapsedMs = Math.max( 0, num( raw.elapsedMs ) ?? 0 );
    const anchor = num( raw.anchor );

    // a running timer needs its anchor, otherwise it is paused where it stood
    if( status === "running" && anchor === null ) return { mode, setMs, status: "paused", elapsedMs, anchor: null, alerting: false };

    return {
        mode,
        setMs,
        status,
        elapsedMs: status === "finished" ? setMs : elapsedMs,
        anchor: status === "running" ? anchor : null,
        alerting: status === "finished" && raw.alerting === true,
    };

}
