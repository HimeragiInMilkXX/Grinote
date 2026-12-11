import { describe, expect, it } from "vitest";
import { TIMER_SET_MAX_MS } from "./config";
import { clampPoint, emptyStored, parseStored } from "./stored";
import {
    acknowledgeTimer, asTimerState, changeTimer, defaultTimerState, displayMsAt, elapsedAt, finishTimer, isExpired, pauseTimer,
    remainingAt, resetTimer, runOf, startTimer, type MiniTimerState,
} from "./timer-state";

const T0 = 1_000_000;
const down = ( setMs: number ): MiniTimerState => ( { ...defaultTimerState(), mode: "down", setMs } );
const up = (): MiniTimerState => ( { ...defaultTimerState(), mode: "up" } );

describe( "count-up", () => {

    it( "counts from the start and keeps the time while paused", () => {
        const running = startTimer( up(), T0 );
        expect( running.status ).toBe( "running" );
        expect( elapsedAt( running, T0 + 5000 ) ).toBe( 5000 );

        const paused = pauseTimer( running, T0 + 5000 );
        expect( paused.status ).toBe( "paused" );
        expect( elapsedAt( paused, T0 + 99_000 ) ).toBe( 5000 );

        const again = startTimer( paused, T0 + 10_000 );
        expect( elapsedAt( again, T0 + 12_000 ) ).toBe( 7000 );
    } );

    it( "never expires", () => {
        expect( isExpired( startTimer( up(), T0 ), T0 + 9e9 ) ).toBe( false );
        expect( finishTimer( startTimer( up(), T0 ) ).status ).toBe( "running" );
    } );

} );

describe( "countdown", () => {

    it( "runs down from the set time", () => {
        const running = startTimer( down( 60_000 ), T0 );
        expect( remainingAt( running, T0 + 15_000 ) ).toBe( 45_000 );
        expect( displayMsAt( running, T0 + 15_000 ) ).toBe( 45_000 );
        expect( isExpired( running, T0 + 59_999 ) ).toBe( false );
        expect( isExpired( running, T0 + 60_000 ) ).toBe( true );
    } );

    it( "pauses and resumes with the time left", () => {
        const paused = pauseTimer( startTimer( down( 60_000 ), T0 ), T0 + 20_000 );
        expect( remainingAt( paused, T0 + 500_000 ) ).toBe( 40_000 );
        const resumed = startTimer( paused, T0 + 100_000 );
        expect( remainingAt( resumed, T0 + 110_000 ) ).toBe( 30_000 );
    } );

    it( "can't start with no time set", () => {
        expect( startTimer( down( 0 ), T0 ).status ).toBe( "idle" );
    } );

    it( "finishes at 0 and raises the alert until acknowledged", () => {
        const done = finishTimer( startTimer( down( 30_000 ), T0 ) );
        expect( done.status ).toBe( "finished" );
        expect( done.alerting ).toBe( true );
        expect( remainingAt( done, T0 + 1e9 ) ).toBe( 0 );
        // a finished timer doesn't restart until it is reset
        expect( startTimer( done, T0 + 40_000 ) ).toBe( done );
        expect( acknowledgeTimer( done ).alerting ).toBe( false );
        expect( resetTimer( done ).status ).toBe( "idle" );
    } );

    it( "never shows more than the set time or less than 0", () => {
        const running = startTimer( down( 10_000 ), T0 );
        expect( remainingAt( running, T0 - 5000 ) ).toBe( 10_000 );
        expect( remainingAt( running, T0 + 1e9 ) ).toBe( 0 );
    } );

} );

describe( "changeTimer", () => {

    it( "changes mode and length only while idle", () => {
        expect( changeTimer( defaultTimerState(), { mode: "up" } ).mode ).toBe( "up" );
        expect( changeTimer( defaultTimerState(), { setMs: 90_000 } ).setMs ).toBe( 90_000 );
        const running = startTimer( defaultTimerState(), T0 );
        expect( changeTimer( running, { mode: "up", setMs: 1000 } ) ).toBe( running );
    } );

    it( "limits and rounds the length to whole seconds", () => {
        expect( changeTimer( defaultTimerState(), { setMs: -5 } ).setMs ).toBe( 0 );
        expect( changeTimer( defaultTimerState(), { setMs: 1e12 } ).setMs ).toBe( TIMER_SET_MAX_MS );
        expect( changeTimer( defaultTimerState(), { setMs: 1499 } ).setMs ).toBe( 1000 );
    } );

} );

describe( "runOf", () => {

    it( "is null when the timer never ran", () => {
        expect( runOf( defaultTimerState(), T0 ) ).toBeNull();
        expect( runOf( startTimer( up(), T0 ), T0 ) ).toBeNull();
    } );

    it( "describes a reset count-up", () => {
        const paused = pauseTimer( startTimer( up(), T0 ), T0 + 4000 );
        expect( runOf( paused, T0 + 9000 ) ).toEqual( { mode: "up", set_ms: 0, elapsed_ms: 4000, finished: false } );
    } );

    it( "describes a countdown, finished or not", () => {
        const partial = pauseTimer( startTimer( down( 60_000 ), T0 ), T0 + 10_000 );
        expect( runOf( partial, T0 + 20_000 ) ).toEqual( { mode: "down", set_ms: 60_000, elapsed_ms: 10_000, finished: false } );
        const done = finishTimer( startTimer( down( 60_000 ), T0 ) );
        expect( runOf( done, T0 + 70_000 ) ).toEqual( { mode: "down", set_ms: 60_000, elapsed_ms: 60_000, finished: true } );
    } );

} );

describe( "asTimerState", () => {

    it( "round-trips a running timer", () => {
        const s = startTimer( down( 60_000 ), T0 );
        expect( asTimerState( JSON.parse( JSON.stringify( s ) ) ) ).toEqual( s );
    } );

    it( "pauses a running timer that lost its anchor", () => {
        expect( asTimerState( { mode: "up", status: "running", elapsedMs: 3000 } ) ).toMatchObject( { status: "paused", elapsedMs: 3000, anchor: null } );
    } );

    it( "falls back to the default for junk", () => {
        expect( asTimerState( null ) ).toEqual( defaultTimerState() );
        expect( asTimerState( { setMs: "x", elapsedMs: -4, status: "weird" } ) ).toMatchObject( { status: "idle", elapsedMs: 0 } );
    } );

} );

describe( "stored state", () => {

    it( "gives a clean state for nothing or junk", () => {
        expect( parseStored( null ) ).toEqual( emptyStored() );
        expect( parseStored( "{not json" ) ).toEqual( emptyStored() );
        expect( parseStored( "[]" ) ).toEqual( emptyStored() );
    } );

    it( "round-trips", () => {
        const s = emptyStored();
        s.calculator.mode = "open";
        s.calculator.pos = { x: 10, y: 20 };
        s.timer.mode = "minimized";
        s.timer.bubble = { x: 5, y: 6 };
        s.timer.timer = startTimer( down( 60_000 ), T0 );
        expect( parseStored( JSON.stringify( s ) ) ).toEqual( s );
    } );

    it( "drops bad positions and modes", () => {
        const s = parseStored( JSON.stringify( { calculator: { mode: "huge", pos: { x: "a", y: 1 } } } ) );
        expect( s.calculator.mode ).toBe( "closed" );
        expect( s.calculator.pos ).toBeNull();
    } );

} );

describe( "clampPoint", () => {

    const view = { width: 1000, height: 800 };
    const size = { width: 300, height: 400 };

    it( "keeps a window inside the viewport", () => {
        expect( clampPoint( { x: -50, y: -10 }, size, view ) ).toEqual( { x: 0, y: 0 } );
        expect( clampPoint( { x: 900, y: 700 }, size, view ) ).toEqual( { x: 700, y: 400 } );
        expect( clampPoint( { x: 100, y: 100 }, size, view ) ).toEqual( { x: 100, y: 100 } );
    } );

    it( "handles a window bigger than the viewport", () => {
        expect( clampPoint( { x: 50, y: 50 }, { width: 2000, height: 2000 }, view ) ).toEqual( { x: 0, y: 0 } );
    } );

} );
