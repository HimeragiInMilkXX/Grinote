import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastTextForHex, isHexColor, isProjectColor, normalizeProjectColor, pickDefaultColor, PROJECT_COLOR_KEYS, PROJECT_COLORS, projectColorHex, projectColorStyle } from "./colors";

describe( "project colors", () => {

    it( "has one style per legacy key, in key order", () => {
        expect( PROJECT_COLORS.map( c => c.key ) ).toEqual( [ ...PROJECT_COLOR_KEYS ] );
    } );

    it( "matches the keys allowed by the original and hex DB check constraints", () => {
        const sql = readFileSync( join( process.cwd(), "supabase/migrations/20261224000001_project_color_hex.sql" ), "utf8" );
        expect( sql ).toContain( "^#[0-9a-fA-F]{6}$" );
        const check = sql.match( /or color in \(([^)]*)\)/ )?.[ 1 ] ?? "";
        const keys = [ ...check.matchAll( /'([a-z]+)'/g ) ].map( m => m[ 1 ] );
        expect( keys ).toEqual( [ ...PROJECT_COLOR_KEYS ] );
    } );

    it( "validates hex codes and legacy preset keys", () => {
        expect( isHexColor( "#ff0000" ) ).toBe( true );
        expect( isHexColor( "#00BD9D" ) ).toBe( true );
        expect( isHexColor( "#fff" ) ).toBe( false );
        expect( isHexColor( "teal" ) ).toBe( false );

        expect( isProjectColor( "teal" ) ).toBe( true );
        expect( isProjectColor( "#ff0000" ) ).toBe( true );
        expect( isProjectColor( "#00BD9D" ) ).toBe( true );
        expect( isProjectColor( "nope" ) ).toBe( false );
        expect( isProjectColor( null ) ).toBe( false );
    } );

    it( "normalizes legacy keys and hex codes to lowercase #rrggbb", () => {
        expect( projectColorHex( "teal" ) ).toBe( "#0f766e" );
        expect( projectColorHex( "#00BD9D" ) ).toBe( "#00bd9d" );
        expect( normalizeProjectColor( "violet" ) ).toBe( "#7c3aed" );
        expect( projectColorHex( "nope" ) ).toBe( "#0f766e" );
        expect( projectColorHex( null ) ).toBe( "#0f766e" );
    } );

    it( "computes readable contrast text color for hex backgrounds", () => {
        expect( contrastTextForHex( "#0f766e" ) ).toBe( "#ffffff" );
        expect( contrastTextForHex( "#ffffff" ) ).toBe( "#1a0b15" );
        expect( contrastTextForHex( "#f5ca83" ) ).toBe( "#1a0b15" );
    } );

    it( "falls back to the first color for unknown values", () => {
        expect( projectColorStyle( "nope" ).key ).toBe( "teal" );
        expect( projectColorStyle( null ).key ).toBe( "teal" );
        expect( projectColorStyle( "rose" ).key ).toBe( "rose" );
    } );

    it( "picks the first unused hex color", () => {
        expect( pickDefaultColor( [] ) ).toBe( "#0f766e" );
        expect( pickDefaultColor( [ "teal", "#7c3aed" ] ) ).toBe( "#b45309" );
    } );

    it( "cycles once every preset color is used", () => {
        expect( pickDefaultColor( [ ...PROJECT_COLOR_KEYS ] ) ).toBe( "#0f766e" );
        expect( pickDefaultColor( [ ...PROJECT_COLOR_KEYS, "#0f766e" ] ) ).toBe( "#b45309" );
    } );

} );
