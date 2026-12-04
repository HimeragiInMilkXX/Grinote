/**
 * The inventory document stored in `project_inventory.state` (jsonb), one per project.
 * Everything here is pure: actions read the row, apply a pure change, and write it back with an
 * optimistic version check (RPC commit_inventory / complete_task_with_reward).
 */

import { INVENTORY_CONFIG } from "./config";
import {
    DISCOVERY_BY_KEY, ENHANCEMENT_BY_KEY, FOOD_BY_KEY, FOOD_CATEGORY_KEYS, RECIPE_BY_KEY, stockKindOf,
    type FoodCategory,
} from "./catalog";

export type Preference = "preferred" | "neutral" | "disliked";

export interface CategorySaturation {
    /** 0..saturationMax */
    value: number;
    /** Feeds counted towards the next saturation step (can be fractional after a reduction). */
    progress: number;
}

export interface ActiveEffect {
    /** Tasks (task_xp_boost) or matching feeds (preference_shift) left. */
    remaining: number;
    activatedAt: string;
}

export interface StreakRestore {
    /** Day key of the last completion before the break this restore bridges. */
    anchorKey: string;
    /** Streak days added on top of the chain that follows the break. */
    amount: number;
    item: string;
    usedAt: string;
    /** Day key (REWARD_DAY_TIMEZONE) the restore was used on. */
    usedOnKey: string;
}

export interface InventoryState {
    /** Held quantities of foods, ingredients and enhancements (key -> quantity > 0). */
    items: Record<string, number>;
    /** Unlocked recipe keys. */
    recipes: string[];
    /** Discovery keys found so far. */
    discoveries: string[];
    saturation: Record<FoodCategory, CategorySaturation>;
    /** Start of the hour from which the next hourly decay is counted. */
    decayAt: string | null;
    /** Pending saturation gain reduction from a recipe (forest parfait, harvest bread). */
    gainReduction: { factor: number; feeds: number } | null;
    /** Active enhancement effects by enhancement key. */
    effects: Record<string, ActiveEffect>;
    /** Sum of time bonuses not yet turned into a choice reward. */
    timeBonus: number;
    /** Streak restores, newest last. */
    streakRestores: StreakRestore[];
    /** Starter pack given (tutorial). */
    starterGiven: boolean;
    /** Test panel overrides (ignored unless the test panel is enabled). */
    debug?: { streak?: { current: number; lost: number } };
}

export interface CharacterPreferences {
    preferred: string[];
    disliked: string[];
}

export const emptySaturation = (): Record<FoodCategory, CategorySaturation> =>
    Object.fromEntries( FOOD_CATEGORY_KEYS.map( c => [ c, { value: 0, progress: 0 } ] ) ) as Record<FoodCategory, CategorySaturation>;

export function defaultInventoryState(): InventoryState {

    return {
        items: {},
        recipes: [],
        discoveries: [],
        saturation: emptySaturation(),
        decayAt: null,
        gainReduction: null,
        effects: {},
        timeBonus: 0,
        streakRestores: [],
        starterGiven: false,
    };

}

const num = ( v: unknown, fallback = 0 ) => typeof v === "number" && Number.isFinite( v ) ? v : fallback;
const clamp = ( x: number, min: number, max: number ) => Math.min( Math.max( x, min ), max );

/** Reads a stored state tolerantly: unknown keys are dropped, missing parts get defaults. */
export function parseInventoryState( raw: unknown ): InventoryState {

    const state = defaultInventoryState();
    if( !raw || typeof raw !== "object" ) return state;

    const r = raw as Record<string, unknown>;

    if( r.items && typeof r.items === "object" ) {
        for( const [ key, qty ] of Object.entries( r.items as Record<string, unknown> ) ) {
            const n = Math.floor( num( qty ) );
            if( n > 0 && stockKindOf( key ) ) state.items[key] = n;
        }
    }

    if( Array.isArray( r.recipes ) ) state.recipes = [ ...new Set( r.recipes.filter( ( k ): k is string => typeof k === "string" && RECIPE_BY_KEY.has( k ) ) ) ];
    if( Array.isArray( r.discoveries ) ) state.discoveries = [ ...new Set( r.discoveries.filter( ( k ): k is string => typeof k === "string" && DISCOVERY_BY_KEY.has( k ) ) ) ];

    if( r.saturation && typeof r.saturation === "object" ) {
        const s = r.saturation as Record<string, { value?: unknown; progress?: unknown }>;
        for( const c of FOOD_CATEGORY_KEYS ) {
            if( !s[c] ) continue;
            state.saturation[c] = {
                value: clamp( num( s[c].value ), 0, INVENTORY_CONFIG.saturationMax ),
                progress: Math.max( 0, num( s[c].progress ) ),
            };
        }
    }

    if( typeof r.decayAt === "string" && Number.isFinite( Date.parse( r.decayAt ) ) ) state.decayAt = r.decayAt;

    if( r.gainReduction && typeof r.gainReduction === "object" ) {
        const g = r.gainReduction as { factor?: unknown; feeds?: unknown };
        const feeds = Math.floor( num( g.feeds ) );
        if( feeds > 0 ) state.gainReduction = { factor: clamp( num( g.factor, 1 ), 0, 1 ), feeds };
    }

    if( r.effects && typeof r.effects === "object" ) {
        for( const [ key, e ] of Object.entries( r.effects as Record<string, { remaining?: unknown; activatedAt?: unknown }> ) ) {
            const remaining = Math.floor( num( e?.remaining ) );
            if( remaining > 0 && ENHANCEMENT_BY_KEY.has( key ) )
                state.effects[key] = { remaining, activatedAt: typeof e.activatedAt === "string" ? e.activatedAt : new Date( 0 ).toISOString() };
        }
    }

    state.timeBonus = Math.max( 0, num( r.timeBonus ) );

    if( Array.isArray( r.streakRestores ) ) {
        state.streakRestores = r.streakRestores
            .filter( ( x ): x is StreakRestore => !!x && typeof x === "object" && typeof ( x as StreakRestore ).anchorKey === "string" )
            .map( x => ( {
                anchorKey: x.anchorKey,
                amount: Math.max( 0, Math.floor( num( x.amount ) ) ),
                item: String( x.item ?? "" ),
                usedAt: String( x.usedAt ?? "" ),
                usedOnKey: typeof x.usedOnKey === "string" ? x.usedOnKey : String( x.usedAt ?? "" ).slice( 0, 10 ),
            } ) );
    }

    state.starterGiven = r.starterGiven === true;

    const debug = r.debug as InventoryState[ "debug" ] | undefined;
    if( debug?.streak && typeof debug.streak === "object" ) {
        state.debug = { streak: { current: Math.max( 0, Math.floor( num( debug.streak.current ) ) ), lost: Math.max( 0, Math.floor( num( debug.streak.lost ) ) ) } };
    }

    return state;

}

/** Deep copy (states are small; actions never mutate their input). */
export const cloneState = ( state: InventoryState ): InventoryState => structuredClone( state );

export const quantityOf = ( state: InventoryState, key: string ) => state.items[key] ?? 0;

export function addItem( state: InventoryState, key: string, qty: number ) {

    const next = quantityOf( state, key ) + qty;
    if( next > 0 ) state.items[key] = next;
    else delete state.items[key];

}

const HOUR_MS = 60 * 60 * 1000;

/**
 * Applies the hourly saturation decay up to `now` (full hours only). The first call just starts
 * the clock. Returns a new state.
 */
export function applyHourlyDecay( state: InventoryState, now: Date ): InventoryState {

    const next = cloneState( state );
    const nowMs = now.getTime();

    if( !next.decayAt ) {
        next.decayAt = new Date( nowMs ).toISOString();
        return next;
    }

    const from = Date.parse( next.decayAt );
    const hours = Math.floor( ( nowMs - from ) / HOUR_MS );

    if( hours <= 0 ) return next;

    const amount = hours * INVENTORY_CONFIG.saturationDecayPerHour;
    for( const c of FOOD_CATEGORY_KEYS ) next.saturation[c].value = Math.max( 0, next.saturation[c].value - amount );

    next.decayAt = new Date( from + hours * HOUR_MS ).toISOString();

    return next;

}

/** Removes `amount` saturation from every category (task completion). */
export function decayAllSaturation( state: InventoryState, amount: number ) {

    for( const c of FOOD_CATEGORY_KEYS ) state.saturation[c].value = Math.max( 0, state.saturation[c].value - amount );

}

/** Efficiency (0..1) of a category: 100 - saturation %. */
export const efficiencyOf = ( state: InventoryState, category: FoodCategory ) => ( 100 - state.saturation[category].value ) / 100;

/** Minutes until the next hourly decay tick (null before the clock started). */
export function minutesToNextDecay( state: InventoryState, now: Date ): number | null {

    if( !state.decayAt ) return null;
    const elapsed = ( now.getTime() - Date.parse( state.decayAt ) ) % HOUR_MS;
    return Math.max( 0, Math.ceil( ( HOUR_MS - elapsed ) / 60000 ) );

}

export function preferenceOf( prefs: CharacterPreferences, foodKey: string ): Preference {

    if( prefs.preferred.includes( foodKey ) ) return "preferred";
    if( prefs.disliked.includes( foodKey ) ) return "disliked";
    return "neutral";

}

/** Preferences from a `characters` row (unknown food keys are ignored). */
export function preferencesFromCharacter( c: { preferred_foods?: string[] | null; disliked_foods?: string[] | null } | null | undefined ): CharacterPreferences {

    const valid = ( list: string[] | null | undefined ) => ( list ?? [] ).filter( k => FOOD_BY_KEY.has( k ) );
    return { preferred: valid( c?.preferred_foods ), disliked: valid( c?.disliked_foods ) };

}

export const PREFERENCE_LABEL: Record<Preference, string> = { preferred: "好物", neutral: "ふつう", disliked: "苦手" };
