import { describe, expect, it } from "vitest";
import { COUNTER_QUESTION, COUNTER_TOPIC, counterPurposeOf, needsCounterQuestion } from "./counter-question";

describe( "needsCounterQuestion", () => {

    const usage = { counter: 3 };

    it( "asks when the counter is above 0 and the report has content", () => {
        expect( needsCounterQuestion( usage, [], false, false ) ).toBe( true );
    } );

    it( "does not ask without a counter", () => {
        expect( needsCounterQuestion( { counter: 0 }, [], false, false ) ).toBe( false );
        expect( needsCounterQuestion( null, [], false, false ) ).toBe( false );
        expect( needsCounterQuestion( undefined, [], false, false ) ).toBe( false );
    } );

    it( "does not ask for an empty report", () => {
        expect( needsCounterQuestion( usage, [], true, false ) ).toBe( false );
    } );

    it( "does not ask when the user cut the questions short", () => {
        expect( needsCounterQuestion( usage, [], false, true ) ).toBe( false );
    } );

    it( "asks only once, whether it was answered or skipped", () => {
        expect( needsCounterQuestion( usage, [ { topic: COUNTER_TOPIC } ], false, false ) ).toBe( false );
        expect( needsCounterQuestion( usage, [ {}, { topic: "other" } ], false, false ) ).toBe( true );
    } );

} );

describe( "COUNTER_QUESTION", () => {

    it( "names the value", () => {
        expect( COUNTER_QUESTION( 12 ) ).toBe( "カウンターの値（12）は何を数えたものですか？" );
    } );

} );

describe( "counterPurposeOf", () => {

    it( "returns the answer of the counter entry", () => {
        expect( counterPurposeOf( [ { topic: COUNTER_TOPIC, answer: "  腕立て伏せの回数 ", skipped: false } ] ) ).toBe( "腕立て伏せの回数" );
    } );

    it( "returns null when there is no usable answer", () => {
        expect( counterPurposeOf( [] ) ).toBeNull();
        expect( counterPurposeOf( [ { answer: "x", skipped: false } ] ) ).toBeNull();
        expect( counterPurposeOf( [ { topic: COUNTER_TOPIC, answer: "", skipped: true } ] ) ).toBeNull();
        expect( counterPurposeOf( [ { topic: COUNTER_TOPIC, answer: "  ", skipped: false } ] ) ).toBeNull();
    } );

} );
