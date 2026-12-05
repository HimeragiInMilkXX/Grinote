import { describe, expect, it } from "vitest";
import { ruleTimerSuggestion, storedTimerSuggestion, suggestionToChoice, timerSuggestionBasis } from "./suggest";

const task = ( minutes: number, extra: Partial<{ description: string; isLoop: boolean }> = {} ) => ( {
    task_name: "スケール練習",
    description: extra.description ?? "",
    isLoop: extra.isLoop ?? false,
    time_limit: { hours: Math.floor( minutes / 60 ), minutes: minutes % 60, seconds: 0 },
} );

describe( "ruleTimerSuggestion", () => {

    it( "picks a timer from the session length", () => {
        expect( ruleTimerSuggestion( task( 10 ) ).mode ).toBe( "flowtime" );
        expect( ruleTimerSuggestion( task( 25 ) ).mode ).toBe( "pomodoro" );
        expect( ruleTimerSuggestion( task( 50 ) ).mode ).toBe( "deep" );
        expect( ruleTimerSuggestion( task( 120 ) ) ).toMatchObject( { mode: "flowtime", flowSuggestMin: 90 } );
        expect( ruleTimerSuggestion( task( 0 ) ).mode ).toBe( "flowtime" );
    });

    it( "survives a broken duration (NaN minutes)", () => {
        expect( ruleTimerSuggestion( { task_name: "x", time_limit: { hours: 0, minutes: NaN, seconds: 0 } } ).mode ).toBe( "flowtime" );
    });

});

describe( "timerSuggestionBasis", () => {

    it( "changes when the task changes and ignores whitespace", () => {
        const base = timerSuggestionBasis( task( 25 ) );
        expect( timerSuggestionBasis( { ...task( 25 ), task_name: " スケール練習 " } ) ).toBe( base );
        expect( timerSuggestionBasis( task( 30 ) ) ).not.toBe( base );
        expect( timerSuggestionBasis( task( 25, { isLoop: true } ) ) ).not.toBe( base );
        expect( timerSuggestionBasis( task( 25, { description: "new" } ) ) ).not.toBe( base );
    });

});

describe( "storedTimerSuggestion", () => {

    it( "reuses a matching suggestion and drops a stale or broken one", () => {
        const basis = timerSuggestionBasis( task( 10 ) );
        expect( storedTimerSuggestion( { mode: "flowtime", flowSuggestMin: 25, reason: "短い", basis, model: "m" }, basis ) )
            .toEqual( { mode: "flowtime", flowSuggestMin: 25, reason: "短い", source: "ai", model: "m", basis } );
        expect( storedTimerSuggestion( { mode: "deep", reason: "x", basis: "other" }, basis ) ).toBeNull();
        expect( storedTimerSuggestion( { mode: "nope", reason: "x", basis }, basis ) ).toBeNull();
        expect( storedTimerSuggestion( null, basis ) ).toBeNull();
    });

    it( "clamps a bad flowtime interval", () => {
        const basis = "b";
        expect( storedTimerSuggestion( { mode: "flowtime", flowSuggestMin: 999, reason: "x", basis }, basis )?.flowSuggestMin ).toBe( 50 );
    });

});

describe( "suggestionToChoice", () => {

    it( "maps to a picker choice", () => {
        expect( suggestionToChoice( { mode: "deep" } ) ).toEqual( { mode: "deep" } );
        expect( suggestionToChoice( { mode: "flowtime", flowSuggestMin: 25 } ) ).toEqual( { mode: "flowtime", config: { flowSuggestMin: 25 } } );
    });

});
