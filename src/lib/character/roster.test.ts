import { describe, expect, it } from "vitest";
import {
    allowedCharacterSlots, characterXpCap, highestRosterGrowthStage,
    splitCharacterAward, transferableOverflow,
} from "./roster";

describe( "project character roster", () => {

    it( "derives the stamped level-50 cap from the character curve", () => {
        expect( characterXpCap() ).toBe( 44_750 );
        expect( characterXpCap( { 1: 10 } ) ).toBe( 2_450 );
    } );

    it( "keeps growing up to the cap and sends the surplus to overflow", () => {
        expect( splitCharacterAward( 60, 44_740, 44_750 ) ).toEqual( { growth: 10, overflow: 50 } );
        expect( splitCharacterAward( 30, 44_750, 44_750 ) ).toEqual( { growth: 0, overflow: 30 } );
    } );

    it( "uses the strongest stage even when the active character is younger", () => {
        const characters = { growth_step: { 1: 50, 10: 100, 50: 500 } };
        const roster = [
            { level: 1, is_active: true, characters },
            { level: 10, is_active: false, characters },
        ];
        expect( highestRosterGrowthStage( roster ) ).toMatchObject( { stage: 1, maxStage: 2 } );
    } );

    it( "unlocks a slot from each evolution and caps transfers at available room", () => {
        expect( allowedCharacterSlots( [ { evolved_at: null } ] ) ).toBe( 1 );
        expect( allowedCharacterSlots( Array( 3 ).fill( { evolved_at: "2026-12-12" } ) ) ).toBe( 3 );
        expect( transferableOverflow( 100, 80, 2_425, 2_450 ) ).toBe( 25 );
    } );

} );
