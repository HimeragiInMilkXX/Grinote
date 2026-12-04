import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import {
    DISCOVERIES, DISCOVERY_BY_KEY, ENHANCEMENT_BY_KEY, ENHANCEMENTS, FOOD_BY_KEY, FOOD_CATEGORY_KEYS, FOODS,
    INGREDIENT_BY_KEY, INGREDIENTS, RECIPES, itemImage, type ItemKind,
} from "./catalog";
import { INVENTORY_CONFIG } from "./config";

describe( "catalog", () => {

    const all: [ ItemKind, readonly { key: string }[] ][] = [
        [ "food", FOODS ], [ "ingredient", INGREDIENTS ], [ "recipe", RECIPES ], [ "enhancement", ENHANCEMENTS ], [ "discovery", DISCOVERIES ],
    ];

    it( "has unique keys across every kind (keys are stored in the DB)", () => {
        const keys = all.flatMap( ( [ , list ] ) => list.map( i => i.key ) );
        expect( new Set( keys ).size ).toBe( keys.length );
        for( const key of keys ) expect( key ).toMatch( /^[a-z][a-z0-9_]*$/ );
    });

    it( "every food has a known category", () => {
        for( const f of FOODS ) expect( FOOD_CATEGORY_KEYS ).toContain( f.category );
    });

    it( "every recipe combines an existing food and ingredient", () => {
        for( const r of RECIPES ) {
            expect( FOOD_BY_KEY.has( r.food ), r.key ).toBe( true );
            expect( INGREDIENT_BY_KEY.has( r.ingredient ), r.key ).toBe( true );
            expect( r.bonus ).toBeGreaterThanOrEqual( 0 );
            if( r.special?.kind === "recover_saturation" ) expect( FOOD_CATEGORY_KEYS ).toContain( r.special.category );
        }
    });

    it( "enhancements and discoveries point at each other one to one", () => {
        for( const e of ENHANCEMENTS ) {
            const d = DISCOVERY_BY_KEY.get( e.discovery );
            expect( d, e.key ).toBeDefined();
            expect( d!.enhancement ).toBe( e.key );
            expect( e.maxHold ).toBeGreaterThan( 0 );
        }
        for( const d of DISCOVERIES ) expect( ENHANCEMENT_BY_KEY.get( d.enhancement )?.discovery ).toBe( d.key );
    });

    it( "config rates are consistent", () => {
        const r = INVENTORY_CONFIG.rarityDropRate;
        expect( r.standard + r.rare ).toBeCloseTo( 1 );
        expect( INVENTORY_CONFIG.saturationMax ).toBeLessThanOrEqual( 100 );
        expect( INVENTORY_CONFIG.dailyRecipeIngredientEvery % INVENTORY_CONFIG.dailyRecipeEvery ).toBe( 0 );
    });

    it( "every item has an icon in public/items (run `npm run items:icons`)", () => {
        for( const [ kind, list ] of all ) {
            for( const item of list ) {
                const file = path.join( process.cwd(), "public", itemImage( kind, item.key ) );
                expect( existsSync( file ), file ).toBe( true );
            }
        }
    });

});
