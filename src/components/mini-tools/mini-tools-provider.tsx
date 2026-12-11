"use client";

import { getMiniToolsState, saveMiniToolsUsage, type MiniToolsState } from "@/lib/mini-tools/actions";
import { calcReducer, type CalcAction, type CalcState } from "@/lib/mini-tools/calculator";
import { COUNTER_MAX, miniToolsStorageKey, SAVE_DEBOUNCE_MS } from "@/lib/mini-tools/config";
import { clampCounter, type MiniTimerRun } from "@/lib/mini-tools/schema";
import { emptyStored, parseStored, type Point, type StoredMiniTools, type WindowMode } from "@/lib/mini-tools/stored";
import {
    acknowledgeTimer, changeTimer, displayMsAt, elapsedAt, finishTimer, isExpired, pauseTimer, remainingAt, resetTimer, runOf, startTimer,
    type MiniTimerMode, type MiniTimerState,
} from "@/lib/mini-tools/timer-state";
import { timerVersionAtom } from "@/atoms/timer_atoms";
import { notifyTimer } from "@/components/project/onair/timer/timer-notify";
import { useAtomValue } from "jotai";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useStopwatch, useTimer } from "react-timer-hook";
import { toast } from "sonner";
import MiniToolsLayer from "./mini-tools-layer";
import { MiniTimerClockContext, MiniToolsContext, type MiniToolsContextValue, type ToolId } from "./mini-tools-context";

const POLL_MS = 60_000;

interface Pending {
    counter: number | null;
    opens: number;
    calculations: number;
    runs: MiniTimerRun[];
}

const emptyPending = (): Pending => ( { counter: null, opens: 0, calculations: 0, runs: [] } );
const isEmptyPending = ( p: Pending ) => p.counter === null && p.opens === 0 && p.calculations === 0 && p.runs.length === 0;

const formatShort = ( ms: number ) => {
    const s = Math.round( ms / 1000 );
    const h = Math.floor( s / 3600 ), m = Math.floor( ( s % 3600 ) / 60 ), sec = s % 60;
    return [ h > 0 ? `${h}時間` : "", m > 0 ? `${m}分` : "", sec > 0 || ( h === 0 && m === 0 ) ? `${sec}秒` : "" ].join( "" );
};

/**
 * The mini tools of the project's running task (MVP 8.9): counter, calculator, mini timer. Mounted
 * in the project layout so the state survives page changes. It follows the project's open record
 * (loaded on mount, page change, focus, every minute and after each work-timer action); when the
 * project has no open record every window closes and the local state is cleared.
 *
 * Database (via `saveMiniToolsUsage`): the counter value, calculator opens / calculations and the
 * mini-timer runs. localStorage (per record): window positions and modes, calculator display and
 * the mini timer.
 */
export default function MiniToolsProvider( { projectId, children }: { projectId: string; children: ReactNode } ) {

    const version = useAtomValue( timerVersionAtom );
    const pathname = usePathname();

    const [ ready, setReady ] = useState( false );
    const [ recordId, setRecordId ] = useState<number | null>( null );
    const [ counter, setCounterState ] = useState( 0 );
    const [ stored, setStored ] = useState<StoredMiniTools>( emptyStored );
    const [ attention, setAttention ] = useState<Record<ToolId, number>>( { calculator: 0, timer: 0 } );

    const recordIdRef = useRef<number | null>( null );
    const storedRef = useRef<StoredMiniTools>( stored );
    const counterRef = useRef( 0 );
    const pending = useRef<Pending>( emptyPending() );
    const debounce = useRef<ReturnType<typeof setTimeout> | null>( null );
    const saveChain = useRef<Promise<void>>( Promise.resolve() );
    const lastErrorAt = useRef( 0 );
    const loading = useRef<Promise<void> | null>( null );

    // ---- saving to the database ----

    const drain = useCallback( () => {

        saveChain.current = saveChain.current.then( async () => {

            for( ;; ) {

                const rid = recordIdRef.current;
                const batch = pending.current;

                if( rid === null ) { pending.current = emptyPending(); return; }
                if( isEmptyPending( batch ) ) return;

                // one timer run per request: the rest stays pending for the next round
                const [ run, ...restRuns ] = batch.runs;
                pending.current = { counter: null, opens: 0, calculations: 0, runs: restRuns };

                const res = await saveMiniToolsUsage( rid, projectId, {
                    ...( batch.counter !== null ? { counter: batch.counter } : {} ),
                    ...( batch.opens > 0 || batch.calculations > 0 ? { calculatorDelta: { opens: batch.opens, calculations: batch.calculations } } : {} ),
                    ...( run ? { timerRun: run } : {} ),
                } );

                if( !res.ok ) {

                    // keep it for the next try (a newer counter value wins)
                    const now = pending.current;
                    pending.current = {
                        counter: now.counter ?? batch.counter,
                        opens: now.opens + batch.opens,
                        calculations: now.calculations + batch.calculations,
                        runs: run ? [ run, ...now.runs ] : now.runs,
                    };

                    if( Date.now() - lastErrorAt.current > 10_000 ) {
                        lastErrorAt.current = Date.now();
                        toast.error( res.message );
                    }

                    return;

                }

            }

        } );

        return saveChain.current;

    }, [ projectId ] );

    const scheduleSave = useCallback( () => {

        if( debounce.current ) clearTimeout( debounce.current );
        debounce.current = setTimeout( () => { debounce.current = null; void drain(); }, SAVE_DEBOUNCE_MS );

    }, [ drain ] );

    const enqueue = useCallback( ( change: Partial<Pick<Pending, "counter">> & { opens?: number; calculations?: number; run?: MiniTimerRun | null } ) => {

        const p = pending.current;

        pending.current = {
            counter: change.counter !== undefined ? change.counter : p.counter,
            opens: p.opens + ( change.opens ?? 0 ),
            calculations: p.calculations + ( change.calculations ?? 0 ),
            runs: change.run ? [ ...p.runs, change.run ] : p.runs,
        };

        scheduleSave();

    }, [ scheduleSave ] );

    // ---- local (per record) state ----

    const updateStored = useCallback( ( update: ( s: StoredMiniTools ) => StoredMiniTools ) => {

        const next = update( storedRef.current );
        if( next === storedRef.current ) return;

        storedRef.current = next;
        setStored( next );

        const rid = recordIdRef.current;
        if( rid === null ) return;

        try { localStorage.setItem( miniToolsStorageKey( rid ), JSON.stringify( next ) ); } catch { /* storage full or blocked: the state just isn't kept */ }

    }, [] );

    const updateTimer = useCallback( ( update: ( t: MiniTimerState ) => MiniTimerState ) => {
        updateStored( s => {
            const t = update( s.timer.timer );
            return t === s.timer.timer ? s : { ...s, timer: { ...s.timer, timer: t } };
        } );
    }, [ updateStored ] );

    // a countdown ended: log the run, notify, and flash until it is looked at
    const finishCountdown = useCallback( ( fromReload: boolean ) => {

        const t = storedRef.current.timer.timer;
        if( t.mode !== "down" || t.status !== "running" ) return;

        const done = finishTimer( t );
        enqueue( { run: runOf( done, Date.now() ) } );
        updateTimer( () => done );

        notifyTimer(
            "タイマー終了",
            fromReload ? `ミニタイマー（${formatShort( t.setMs )}）が終了していました` : `ミニタイマー（${formatShort( t.setMs )}）が終了しました`,
            { sound: true, tag: "grinote-mini-timer" }
        );

    }, [ enqueue, updateTimer ] );

    const applyServerState = useCallback( ( res: MiniToolsState | null ) => {

        const previous = recordIdRef.current;

        // no open record: the task is over, so every window closes and the local state goes
        if( res === null ) {

            if( previous !== null ) {
                try { localStorage.removeItem( miniToolsStorageKey( previous ) ); } catch { /* ignore */ }
            }

            if( debounce.current ) { clearTimeout( debounce.current ); debounce.current = null; }
            pending.current = emptyPending();
            recordIdRef.current = null;
            counterRef.current = 0;
            storedRef.current = emptyStored();
            setRecordId( null );
            setCounterState( 0 );
            setStored( storedRef.current );
            setReady( true );
            return;

        }

        if( previous === res.recordId ) {

            // same task: take the database counter only when nothing of ours is waiting to be saved
            if( pending.current.counter === null && !debounce.current ) {
                counterRef.current = res.usage.counter;
                setCounterState( res.usage.counter );
            }

            return;

        }

        // another task (or the first load): start from what the browser kept for this record
        if( previous !== null ) {
            try { localStorage.removeItem( miniToolsStorageKey( previous ) ); } catch { /* ignore */ }
        }

        if( debounce.current ) { clearTimeout( debounce.current ); debounce.current = null; }
        pending.current = emptyPending();

        let json: string | null = null;
        try { json = localStorage.getItem( miniToolsStorageKey( res.recordId ) ); } catch { /* ignore */ }

        recordIdRef.current = res.recordId;
        storedRef.current = parseStored( json );
        counterRef.current = res.usage.counter;

        setRecordId( res.recordId );
        setCounterState( res.usage.counter );
        setStored( storedRef.current );
        setReady( true );

        // a countdown that ran out while the page was closed
        if( isExpired( storedRef.current.timer.timer, Date.now() ) ) finishCountdown( true );

    }, [ finishCountdown ] );

    const load = useRef( () => Promise.resolve() );

    useEffect( () => {

        load.current = () => {

            // one request at a time
            loading.current ??= getMiniToolsState( projectId )
                .then( res => { if( res !== undefined ) applyServerState( res ); } )
                .catch( () => { /* keep what we have */ } )
                .finally( () => { loading.current = null; } );

            return loading.current;

        };

    }, [ projectId, applyServerState ] );

    // reload on mount, page change and after work-timer actions
    useEffect( () => { void load.current(); }, [ version, pathname, projectId, applyServerState ] );

    // reload every minute and when the tab becomes visible / focused
    useEffect( () => {

        const reload = () => { if( document.visibilityState === "visible" ) void load.current(); };

        const id = setInterval( reload, POLL_MS );
        window.addEventListener( "focus", reload );
        document.addEventListener( "visibilitychange", reload );

        return () => {
            clearInterval( id );
            window.removeEventListener( "focus", reload );
            document.removeEventListener( "visibilitychange", reload );
        };

    }, [] );

    // another tab / the end of the task: nothing of this record is saved after it is gone
    useEffect( () => () => { if( debounce.current ) clearTimeout( debounce.current ); }, [] );

    // ---- counter ----

    const setCounter = useCallback( ( value: number ) => {

        if( recordIdRef.current === null ) return;

        const next = clampCounter( value );
        counterRef.current = next;
        setCounterState( next );
        enqueue( { counter: next } );

    }, [ enqueue ] );

    const incrementCounter = useCallback( () => {
        if( counterRef.current >= COUNTER_MAX ) return;
        setCounter( counterRef.current + 1 );
    }, [ setCounter ] );

    const resetCounter = useCallback( () => setCounter( 0 ), [ setCounter ] );

    // ---- windows ----

    const setMode = useCallback( ( id: ToolId, mode: WindowMode ) => {
        updateStored( s => s[ id ].mode === mode ? s : { ...s, [ id ]: { ...s[ id ], mode } } );
    }, [ updateStored ] );

    const acknowledgeTimerAlert = useCallback( () => updateTimer( acknowledgeTimer ), [ updateTimer ] );

    const timerReset = useCallback( () => {

        const t = storedRef.current.timer.timer;

        // a finished countdown was logged when it ended
        if( t.status !== "finished" ) enqueue( { run: runOf( t, Date.now() ) } );

        updateTimer( resetTimer );

    }, [ enqueue, updateTimer ] );

    const openTool = useCallback( ( id: ToolId ) => {

        if( recordIdRef.current === null ) return;

        const mode = storedRef.current[ id ].mode;

        if( mode === "closed" ) {
            setMode( id, "open" );
            if( id === "calculator" ) enqueue( { opens: 1 } );
        } else if( mode === "minimized" ) {
            setMode( id, "open" );
        } else {
            setAttention( a => ( { ...a, [ id ]: a[ id ] + 1 } ) );
        }

        if( id === "timer" ) acknowledgeTimerAlert();

    }, [ setMode, enqueue, acknowledgeTimerAlert ] );

    const minimizeTool = useCallback( ( id: ToolId ) => setMode( id, "minimized" ), [ setMode ] );

    const closeTool = useCallback( ( id: ToolId ) => {

        // closing the timer ends it (the run is logged); the calculator keeps its display
        if( id === "timer" && storedRef.current.timer.timer.status !== "idle" ) timerReset();
        setMode( id, "closed" );

    }, [ setMode, timerReset ] );

    const moveWindow = useCallback( ( id: ToolId, pos: Point ) => {
        updateStored( s => ( { ...s, [ id ]: { ...s[ id ], pos } } ) );
    }, [ updateStored ] );

    const moveBubble = useCallback( ( id: ToolId, bubble: Point ) => {
        updateStored( s => ( { ...s, [ id ]: { ...s[ id ], bubble } } ) );
    }, [ updateStored ] );

    // ---- calculator ----

    const dispatchCalc = useCallback( ( action: CalcAction ) => {

        const current = storedRef.current.calculator.calc;
        const next = calcReducer( current, action );
        if( next === current ) return;

        if( next.evalCount > current.evalCount ) enqueue( { calculations: next.evalCount - current.evalCount } );

        updateStored( s => ( { ...s, calculator: { ...s.calculator, calc: next } } ) );

    }, [ enqueue, updateStored ] );

    // ---- mini timer ----

    const timerStart = useCallback( () => updateTimer( t => startTimer( t, Date.now() ) ), [ updateTimer ] );
    const timerPause = useCallback( () => updateTimer( t => pauseTimer( t, Date.now() ) ), [ updateTimer ] );
    const timerChange = useCallback( ( change: { mode?: MiniTimerMode; setMs?: number } ) => updateTimer( t => changeTimer( t, change ) ), [ updateTimer ] );

    // react-timer-hook does the live ticking; the stored state (timestamps) is the truth and the
    // hooks are rebuilt from it whenever it changes (start, pause, reset, reload)
    const onExpire = useRef( () => { /* set below */ } );
    useEffect( () => { onExpire.current = () => finishCountdown( false ); }, [ finishCountdown ] );

    const stopwatch = useStopwatch( { autoStart: false } );
    const countdown = useTimer( { expiryTimestamp: new Date(), autoStart: false, onExpire: () => onExpire.current() } );

    const t = stored.timer.timer;
    const stopwatchReset = stopwatch.reset;
    const countdownRestart = countdown.restart;

    useEffect( () => {

        const now = Date.now();
        const running = t.status === "running";

        if( t.mode === "up" ) stopwatchReset( new Date( now + elapsedAt( t, now ) ), running );
        else countdownRestart( new Date( now + remainingAt( t, now ) ), running );

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ t.mode, t.status, t.anchor, t.setMs, t.elapsedMs, recordId ] );

    const clockMs = t.status === "running"
        ? ( t.mode === "up" ? stopwatch.totalMilliseconds : countdown.totalMilliseconds )
        : displayMsAt( t, Date.now() );

    // ---- flush ----

    const flush = useCallback( async ( options?: { logOpenTimer?: boolean } ) => {

        if( debounce.current ) { clearTimeout( debounce.current ); debounce.current = null; }

        if( options?.logOpenTimer ) {
            const current = storedRef.current.timer.timer;
            if( current.status === "running" || current.status === "paused" ) enqueue( { run: runOf( current, Date.now() ) } );
            if( debounce.current ) { clearTimeout( debounce.current ); debounce.current = null; }
        }

        await drain();

    }, [ drain, enqueue ] );

    const value = useMemo<MiniToolsContextValue>( () => ( {
        ready, recordId,
        counter, incrementCounter, setCounter, resetCounter, flush,
        windows: stored, attention, openTool, minimizeTool, closeTool, moveWindow, moveBubble,
        calc: stored.calculator.calc, dispatchCalc,
        timer: stored.timer.timer, timerStart, timerPause, timerReset, timerChange, acknowledgeTimerAlert,
    } ), [
        ready, recordId, counter, incrementCounter, setCounter, resetCounter, flush, stored, attention, openTool, minimizeTool, closeTool,
        moveWindow, moveBubble, dispatchCalc, timerStart, timerPause, timerReset, timerChange, acknowledgeTimerAlert,
    ] );

    return (
        <MiniToolsContext.Provider value={value}>
            <MiniTimerClockContext.Provider value={clockMs}>
                {children}
                { recordId !== null && <MiniToolsLayer/> }
            </MiniTimerClockContext.Provider>
        </MiniToolsContext.Provider>
    );

}
