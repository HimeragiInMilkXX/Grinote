"use client";

import type { CalcAction, CalcState } from "@/lib/mini-tools/calculator";
import { emptyStored, type Point, type StoredMiniTools } from "@/lib/mini-tools/stored";
import type { MiniTimerMode, MiniTimerState } from "@/lib/mini-tools/timer-state";
import { createContext, useContext } from "react";

export type ToolId = "calculator" | "timer";

export interface MiniToolsContextValue {
    /** the open record's mini tools are loaded (the bar's buttons work) */
    ready: boolean;
    recordId: number | null;

    counter: number;
    incrementCounter: () => void;
    setCounter: ( value: number ) => void;
    resetCounter: () => void;
    /**
     * Saves everything not saved yet, and logs a mini-timer run that is still open. Call it (and
     * wait for it) right before the task ends (完成 / 諦める), so the last clicks aren't lost.
     */
    flush: ( options?: { logOpenTimer?: boolean } ) => Promise<void>;

    windows: StoredMiniTools;
    /** bumps when an open window should take attention again (its icon was clicked) */
    attention: Record<ToolId, number>;
    /** closed → open (the calculator counts an open), minimized → open, open → attention */
    openTool: ( id: ToolId ) => void;
    minimizeTool: ( id: ToolId ) => void;
    closeTool: ( id: ToolId ) => void;
    moveWindow: ( id: ToolId, pos: Point ) => void;
    moveBubble: ( id: ToolId, pos: Point ) => void;

    calc: CalcState;
    dispatchCalc: ( action: CalcAction ) => void;

    timer: MiniTimerState;
    timerStart: () => void;
    timerPause: () => void;
    timerReset: () => void;
    timerChange: ( change: { mode?: MiniTimerMode; setMs?: number } ) => void;
    acknowledgeTimerAlert: () => void;
}

const noop = () => { /* outside a project */ };

const FALLBACK: MiniToolsContextValue = {
    ready: false, recordId: null,
    counter: 0, incrementCounter: noop, setCounter: noop, resetCounter: noop, flush: async () => { /* nothing to save */ },
    windows: emptyStored(), attention: { calculator: 0, timer: 0 },
    openTool: noop, minimizeTool: noop, closeTool: noop, moveWindow: noop, moveBubble: noop,
    calc: emptyStored().calculator.calc, dispatchCalc: noop,
    timer: emptyStored().timer.timer, timerStart: noop, timerPause: noop, timerReset: noop, timerChange: noop, acknowledgeTimerAlert: noop,
};

export const MiniToolsContext = createContext<MiniToolsContextValue>( FALLBACK );

/** The clock the timer shows (ms), in its own context: it changes every second, nothing else does. */
export const MiniTimerClockContext = createContext( 0 );

export const useMiniTools = () => useContext( MiniToolsContext );
export const useMiniTimerClock = () => useContext( MiniTimerClockContext );
