import { describe, expect, it } from "vitest";
import { asCalcState, calcReducer, ERROR_TEXT, formatNumber, initialCalcState, keyToAction, pendingLine, type CalcAction, type CalcState } from "./calculator";

const run = ( keys: string, from: CalcState = initialCalcState() ) =>
    [ ...keys ].reduce( ( s, k ) => {
        const action = keyToAction( k === "=" ? "Enter" : k );
        return action ? calcReducer( s, action ) : s;
    }, from );

describe( "calculator", () => {

    it( "enters digits and a decimal point", () => {
        expect( run( "123" ).display ).toBe( "123" );
        expect( run( "1.5" ).display ).toBe( "1.5" );
        expect( run( "1.2.3" ).display ).toBe( "1.23" );
        expect( run( "007" ).display ).toBe( "7" );
        expect( run( "." ).display ).toBe( "0." );
    } );

    it( "limits an entry to 12 digits", () => {
        expect( run( "1234567890123456" ).display ).toBe( "123456789012" );
    } );

    it( "adds, subtracts, multiplies and divides", () => {
        expect( run( "2+3=" ).display ).toBe( "5" );
        expect( run( "9-12=" ).display ).toBe( "-3" );
        expect( run( "6*7=" ).display ).toBe( "42" );
        expect( run( "7/2=" ).display ).toBe( "3.5" );
    } );

    it( "chains left to right like a phone calculator", () => {
        expect( run( "1+2*3=" ).display ).toBe( "9" );
        expect( run( "2*3+4=" ).display ).toBe( "10" );
        expect( run( "1+2*" ).display ).toBe( "3" );
    } );

    it( "flips the sign with ±", () => {
        const negate: CalcAction = { type: "negate" };
        expect( calcReducer( run( "5" ), negate ).display ).toBe( "-5" );
        expect( calcReducer( calcReducer( run( "5" ), negate ), negate ).display ).toBe( "5" );
        // nothing to flip on a plain 0, and an error stays an error
        expect( calcReducer( initialCalcState(), negate ).display ).toBe( "0" );
        expect( calcReducer( run( "1/0=" ), negate ).display ).toBe( ERROR_TEXT );
        // a result can be flipped, the second number can start negative, and the entry carries on
        expect( calcReducer( run( "2+3=" ), negate ).display ).toBe( "-5" );
        expect( run( "7", calcReducer( run( "5+" ), negate ) ).display ).toBe( "-7" );
        expect( calcReducer( run( "5+7=" ), negate ).display ).toBe( "-12" );
    } );

    it( "swaps an operator typed twice", () => {
        expect( run( "5+*2=" ).display ).toBe( "10" );
    } );

    it( "continues from a result", () => {
        expect( run( "2+3=*4=" ).display ).toBe( "20" );
    } );

    it( "starts over when a digit follows a result", () => {
        expect( run( "2+3=7" ).display ).toBe( "7" );
        expect( run( "2+3=7=" ).display ).toBe( "7" );
    } );

    it( "rounds to 12 significant digits", () => {
        expect( run( "0.1+0.2=" ).display ).toBe( "0.3" );
        expect( run( "1/3=" ).display ).toBe( "0.333333333333" );
        expect( formatNumber( -0 ) ).toBe( "0" );
    } );

    it( "shows エラー on a division by zero and recovers", () => {
        const s = run( "5/0=" );
        expect( s.display ).toBe( ERROR_TEXT );
        expect( s.error ).toBe( true );
        // operators and = are ignored while in error
        expect( calcReducer( s, { type: "op", op: "+" } ) ).toBe( s );
        expect( calcReducer( s, { type: "equals" } ) ).toBe( s );
        // a digit or C starts over
        expect( calcReducer( s, { type: "digit", digit: "4" } ).display ).toBe( "4" );
        expect( calcReducer( s, { type: "clear" } ).display ).toBe( "0" );
    } );

    it( "also fails when a chained division hits zero", () => {
        expect( run( "5/0+" ).error ).toBe( true );
    } );

    it( "backspace removes the last character, not a result", () => {
        expect( run( "123" ).display ).toBe( "123" );
        const back = ( s: CalcState ) => calcReducer( s, { type: "backspace" } );
        expect( back( run( "123" ) ).display ).toBe( "12" );
        expect( back( run( "1" ) ).display ).toBe( "0" );
        const result = run( "2+3=" );
        expect( back( result ) ).toBe( result );
    } );

    it( "clear resets but keeps the evaluation count", () => {
        const s = calcReducer( run( "2+3=" ), { type: "clear" } );
        expect( s.display ).toBe( "0" );
        expect( s.evalCount ).toBe( 1 );
    } );

    it( "counts every = that evaluated something", () => {
        expect( run( "2+3=" ).evalCount ).toBe( 1 );
        expect( run( "2+3==" ).evalCount ).toBe( 1 );
        expect( run( "2+3=*2=" ).evalCount ).toBe( 2 );
        expect( run( "5/0=" ).evalCount ).toBe( 1 );
        expect( run( "5=" ).evalCount ).toBe( 0 );
        expect( run( "2+3*" ).evalCount ).toBe( 0 );
    } );

    it( "shows the pending operation", () => {
        expect( pendingLine( run( "12+" ) ) ).toBe( "12 +" );
        expect( pendingLine( run( "12*" ) ) ).toBe( "12 ×" );
        expect( pendingLine( run( "12" ) ) ).toBe( "" );
    } );

    it( "ignores an invalid digit action", () => {
        const s = initialCalcState();
        expect( calcReducer( s, { type: "digit", digit: "a" } as CalcAction ) ).toBe( s );
    } );

} );

describe( "keyToAction", () => {

    it( "maps keyboard keys", () => {
        expect( keyToAction( "7" ) ).toEqual( { type: "digit", digit: "7" } );
        expect( keyToAction( "*" ) ).toEqual( { type: "op", op: "*" } );
        expect( keyToAction( "x" ) ).toEqual( { type: "op", op: "*" } );
        expect( keyToAction( "Enter" ) ).toEqual( { type: "equals" } );
        expect( keyToAction( "Escape" ) ).toEqual( { type: "clear" } );
        expect( keyToAction( "Backspace" ) ).toEqual( { type: "backspace" } );
        expect( keyToAction( "q" ) ).toBeNull();
        expect( keyToAction( "F5" ) ).toBeNull();
    } );

} );

describe( "asCalcState", () => {

    it( "keeps a valid state", () => {
        const s = run( "12+3" );
        expect( asCalcState( JSON.parse( JSON.stringify( s ) ) ) ).toEqual( s );
    } );

    it( "falls back to the initial state for junk", () => {
        expect( asCalcState( null ) ).toEqual( initialCalcState() );
        expect( asCalcState( { display: "abc" } ) ).toEqual( initialCalcState() );
        expect( asCalcState( { display: 5 } ) ).toEqual( initialCalcState() );
    } );

    it( "drops an operator without a left side", () => {
        const s = asCalcState( { display: "3", op: "+", acc: null, fresh: true } );
        expect( s.op ).toBeNull();
        expect( s.acc ).toBeNull();
    } );

} );
