import { describe, expect, it } from "vitest";
import { COUNTER_MAX, TIMER_RUNS_MAX } from "./config";
import { appendTimerRun, applyPatch, asMiniToolsUsage, asTimerRun, clampCounter, emptyUsage, hasMiniToolsUsage, type MiniTimerRun } from "./schema";

const run = ( over: Partial<MiniTimerRun> = {} ): MiniTimerRun => ( { mode: "down", set_ms: 60_000, elapsed_ms: 60_000, finished: true, ...over } );

describe( "clampCounter", () => {

    it( "keeps integers in 0..COUNTER_MAX", () => {
        expect( clampCounter( 5 ) ).toBe( 5 );
        expect( clampCounter( -3 ) ).toBe( 0 );
        expect( clampCounter( COUNTER_MAX + 10 ) ).toBe( COUNTER_MAX );
        expect( clampCounter( 4.9 ) ).toBe( 4 );
        expect( clampCounter( "12" ) ).toBe( 12 );
    } );

    it( "turns junk into 0", () => {
        expect( clampCounter( NaN ) ).toBe( 0 );
        expect( clampCounter( undefined ) ).toBe( 0 );
        expect( clampCounter( "abc" ) ).toBe( 0 );
        expect( clampCounter( Infinity ) ).toBe( 0 );
    } );

} );

describe( "asTimerRun", () => {

    it( "repairs a run", () => {
        expect( asTimerRun( { mode: "up", set_ms: 5000, elapsed_ms: 1200.7, finished: true } ) )
            .toEqual( { mode: "up", set_ms: 0, elapsed_ms: 1200, finished: false } );
        expect( asTimerRun( { mode: "down", set_ms: 5000, elapsed_ms: 5000, finished: true } ) )
            .toEqual( { mode: "down", set_ms: 5000, elapsed_ms: 5000, finished: true } );
    } );

    it( "rejects what isn't a run", () => {
        expect( asTimerRun( null ) ).toBeNull();
        expect( asTimerRun( [] ) ).toBeNull();
        expect( asTimerRun( { mode: "sideways" } ) ).toBeNull();
    } );

} );

describe( "appendTimerRun", () => {

    it( "appends a run that ran for some time", () => {
        expect( appendTimerRun( [], run() ) ).toHaveLength( 1 );
    } );

    it( "ignores a run with no time", () => {
        expect( appendTimerRun( [ run() ], run( { elapsed_ms: 0 } ) ) ).toHaveLength( 1 );
    } );

    it( "keeps only the latest TIMER_RUNS_MAX", () => {
        let runs: MiniTimerRun[] = [];
        for( let i = 1; i <= TIMER_RUNS_MAX + 5; i++ ) runs = appendTimerRun( runs, run( { elapsed_ms: i * 1000 } ) );
        expect( runs ).toHaveLength( TIMER_RUNS_MAX );
        expect( runs[ 0 ].elapsed_ms ).toBe( 6000 );
        expect( runs.at( -1 )!.elapsed_ms ).toBe( ( TIMER_RUNS_MAX + 5 ) * 1000 );
    } );

    it( "does not change the given array", () => {
        const runs = [ run() ];
        appendTimerRun( runs, run() );
        expect( runs ).toHaveLength( 1 );
    } );

} );

describe( "asMiniToolsUsage", () => {

    it( "reads a row", () => {
        expect( asMiniToolsUsage( {
            record_id: 1, counter: 7, calculator: { opens: 2, calculations: 5 },
            timer_runs: [ { mode: "up", elapsed_ms: 3000 }, { nope: true } ],
        } ) ).toEqual( {
            counter: 7, calculator: { opens: 2, calculations: 5 },
            timerRuns: [ { mode: "up", set_ms: 0, elapsed_ms: 3000, finished: false } ],
        } );
    } );

    it( "is tolerant", () => {
        expect( asMiniToolsUsage( null ) ).toEqual( emptyUsage() );
        expect( asMiniToolsUsage( "x" ) ).toEqual( emptyUsage() );
        expect( asMiniToolsUsage( { counter: -4, calculator: "bad", timer_runs: "bad" } ) ).toEqual( emptyUsage() );
    } );

} );

describe( "applyPatch", () => {

    it( "sets the counter absolutely", () => {
        expect( applyPatch( { ...emptyUsage(), counter: 3 }, { counter: 10 } ).counter ).toBe( 10 );
        expect( applyPatch( { ...emptyUsage(), counter: 3 }, { counter: 0 } ).counter ).toBe( 0 );
        expect( applyPatch( { ...emptyUsage(), counter: 3 }, {} ).counter ).toBe( 3 );
    } );

    it( "adds the calculator deltas and ignores negative ones", () => {
        const base = { ...emptyUsage(), calculator: { opens: 1, calculations: 4 } };
        expect( applyPatch( base, { calculatorDelta: { opens: 1, calculations: 2 } } ).calculator ).toEqual( { opens: 2, calculations: 6 } );
        expect( applyPatch( base, { calculatorDelta: { opens: -5 } } ).calculator ).toEqual( { opens: 1, calculations: 4 } );
    } );

    it( "appends a timer run", () => {
        expect( applyPatch( emptyUsage(), { timerRun: run() } ).timerRuns ).toHaveLength( 1 );
    } );

} );

describe( "hasMiniToolsUsage", () => {

    it( "is false when nothing was used", () => {
        expect( hasMiniToolsUsage( emptyUsage() ) ).toBe( false );
        expect( hasMiniToolsUsage( null ) ).toBe( false );
    } );

    it( "is true when any tool was used", () => {
        expect( hasMiniToolsUsage( { ...emptyUsage(), counter: 1 } ) ).toBe( true );
        expect( hasMiniToolsUsage( { ...emptyUsage(), calculator: { opens: 1, calculations: 0 } } ) ).toBe( true );
        expect( hasMiniToolsUsage( { ...emptyUsage(), timerRuns: [ run() ] } ) ).toBe( true );
    } );

} );
