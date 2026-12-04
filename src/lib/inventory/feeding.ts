/**
 * Feeding: basic food, a recipe (food + ingredient), or an ingredient alone. Pure; used by the
 * server action, the tooltips / dialogs (previews) and the test panel.
 *
 * Per unit:
 *  - food   XP = foodBaseXp × preference multiplier × category efficiency
 *  - recipe XP = (foodBaseXp × preference multiplier + ingredientXp) × (1 + bonus) × efficiency
 *  - ingredient XP = ingredientXp (no preference, no saturation)
 * Efficiency = (100 - saturation) %, read before the unit is eaten. Each food/recipe unit adds
 * 1 progress (× a pending recipe reduction); every `saturationFeedsPerStep` progress adds
 * `saturationStep` saturation (max `saturationMax`). Leaf of Harmony / Gem of Affection charges
 * shift the preference of matching feeds only.
 */

import { INVENTORY_CONFIG } from "./config";
import { ENHANCEMENTS, FOOD_BY_KEY, INGREDIENT_BY_KEY, RECIPE_BY_KEY, type FoodCategory, type RecipeDef } from "./catalog";
import { InventoryError } from "./errors";
import {
    addItem, cloneState, efficiencyOf, preferenceOf, quantityOf,
    type CharacterPreferences, type InventoryState, type Preference,
} from "./state";

export type FeedKind = "food" | "recipe" | "ingredient";

export interface FeedRequest {
    kind: FeedKind;
    key: string;
    quantity: number;
}

/** Rive trigger the character plays after eating. */
export type FeedReaction = "happy" | "encouraged" | "fail" | "flexing";

export interface FeedUnit {
    xp: number;
    /** Preference the XP used (after a Leaf/Gem shift). */
    preference: Preference | null;
    /** The character's own preference for the food. */
    basePreference: Preference | null;
    /** 0..1, 1 for ingredients. */
    efficiency: number;
    category: FoodCategory | null;
    /** Category saturation after the unit. */
    saturationAfter: number | null;
    /** Enhancement whose charge was used. */
    effectUsed: string | null;
}

export interface FeedResult {
    state: InventoryState;
    units: FeedUnit[];
    totalXp: number;
    /** Quantities removed from the stock. */
    consumed: Record<string, number>;
    reaction: FeedReaction;
}

export const MAX_FEED_QUANTITY = 99;

const c = INVENTORY_CONFIG;

/** Effect key that shifts `from` preference, when active. */
function activeShift( state: InventoryState, from: Preference ): { key: string; to: Preference } | null {

    for( const e of ENHANCEMENTS ) {
        if( e.effect.kind !== "preference_shift" || e.effect.from !== from ) continue;
        if( ( state.effects[e.key]?.remaining ?? 0 ) > 0 ) return { key: e.key, to: e.effect.to };
    }
    return null;

}

function useShiftCharge( state: InventoryState, key: string ) {

    const effect = state.effects[key];
    if( !effect ) return;
    effect.remaining -= 1;
    if( effect.remaining <= 0 ) delete state.effects[key];

}

/** Adds one feed of saturation progress to a category. */
function addSaturation( state: InventoryState, category: FoodCategory ) {

    let factor = 1;
    if( state.gainReduction && state.gainReduction.feeds > 0 ) {
        factor = state.gainReduction.factor;
        state.gainReduction.feeds -= 1;
        if( state.gainReduction.feeds <= 0 ) state.gainReduction = null;
    }

    const s = state.saturation[category];
    s.progress += factor;

    while( s.progress >= c.saturationFeedsPerStep - 1e-9 ) {
        s.progress = Math.max( 0, s.progress - c.saturationFeedsPerStep );
        s.value = Math.min( c.saturationMax, s.value + c.saturationStep );
    }

}

/** Food XP before saturation (preference only). */
export const foodXpFor = ( pref: Preference ) => c.foodBaseXp * c.preferenceMultiplier[pref];

/** XP a recipe gives without saturation (also the XP of a duplicate recipe). */
export function recipeXp( recipe: RecipeDef, prefs: CharacterPreferences ): number {

    return Math.round( ( foodXpFor( preferenceOf( prefs, recipe.food ) ) + c.ingredientXp ) * ( 1 + recipe.bonus ) );

}

function resolveTarget( req: FeedRequest ) {

    if( req.kind === "food" ) {
        const food = FOOD_BY_KEY.get( req.key );
        if( !food ) throw new InventoryError( "unknown_item" );
        return { food, recipe: null, needs: { [food.key]: 1 } as Record<string, number> };
    }
    if( req.kind === "recipe" ) {
        const recipe = RECIPE_BY_KEY.get( req.key );
        if( !recipe ) throw new InventoryError( "unknown_item" );
        return { food: FOOD_BY_KEY.get( recipe.food )!, recipe, needs: { [recipe.food]: 1, [recipe.ingredient]: 1 } as Record<string, number> };
    }
    const ingredient = INGREDIENT_BY_KEY.get( req.key );
    if( !ingredient ) throw new InventoryError( "unknown_item" );
    return { food: null, recipe: null, needs: { [ingredient.key]: 1 } as Record<string, number> };

}

/**
 * Applies a feed. `checkStock: false` previews it without needing the items (tooltips).
 * Throws InventoryError on a rule violation. Never mutates `state`.
 */
export function applyFeed( state: InventoryState, req: FeedRequest, prefs: CharacterPreferences, opts: { checkStock?: boolean } = {} ): FeedResult {

    const checkStock = opts.checkStock ?? true;

    if( !Number.isInteger( req.quantity ) || req.quantity < 1 || req.quantity > MAX_FEED_QUANTITY ) throw new InventoryError( "bad_quantity" );

    const { food, recipe, needs } = resolveTarget( req );

    if( recipe && checkStock && !state.recipes.includes( recipe.key ) ) throw new InventoryError( "recipe_locked" );

    const consumed: Record<string, number> = {};
    for( const [ key, per ] of Object.entries( needs ) ) consumed[key] = per * req.quantity;

    if( checkStock ) {
        for( const [ key, qty ] of Object.entries( consumed ) ) if( quantityOf( state, key ) < qty ) throw new InventoryError( "not_enough" );
    }

    const next = cloneState( state );
    if( checkStock ) for( const [ key, qty ] of Object.entries( consumed ) ) addItem( next, key, -qty );

    const units: FeedUnit[] = [];

    for( let i = 0; i < req.quantity; i++ ) {

        if( !food ) {
            units.push( { xp: c.ingredientXp, preference: null, basePreference: null, efficiency: 1, category: null, saturationAfter: null, effectUsed: null } );
            continue;
        }

        const basePreference = preferenceOf( prefs, food.key );
        let preference = basePreference;
        let effectUsed: string | null = null;

        const shift = activeShift( next, basePreference );
        if( shift ) {
            preference = shift.to;
            effectUsed = shift.key;
            useShiftCharge( next, shift.key );
        }

        const efficiency = efficiencyOf( next, food.category );
        const raw = recipe
            ? ( foodXpFor( preference ) + c.ingredientXp ) * ( 1 + recipe.bonus ) * efficiency
            : foodXpFor( preference ) * efficiency;

        addSaturation( next, food.category );

        const special = recipe?.special;
        if( special?.kind === "saturation_gain_reduction" ) next.gainReduction = { factor: special.factor, feeds: special.feeds };
        if( special?.kind === "recover_saturation" ) {
            const s = next.saturation[special.category];
            s.value = Math.max( 0, s.value - special.amount );
        }

        units.push( {
            xp: Math.max( 0, Math.round( raw ) ),
            preference, basePreference, efficiency,
            category: food.category,
            saturationAfter: next.saturation[food.category].value,
            effectUsed,
        } );

    }

    const first = units[0];
    const reaction: FeedReaction = recipe?.special?.kind === "happy_reaction" ? "flexing"
        : !first.preference ? "encouraged"
        : first.preference === "preferred" ? "happy"
        : first.preference === "disliked" ? "fail"
        : "encouraged";

    return { state: next, units, totalXp: units.reduce( ( sum, u ) => sum + u.xp, 0 ), consumed, reaction };

}

/** XP of the next single unit (tooltips). Never throws for missing stock. */
export function previewNextUnit( state: InventoryState, req: Omit<FeedRequest, "quantity">, prefs: CharacterPreferences ): FeedUnit | null {

    try { return applyFeed( state, { ...req, quantity: 1 }, prefs, { checkStock: false } ).units[0]; }
    catch { return null; }

}

/** The recipe to recommend for a food or ingredient: owned and cookable now, best XP first. */
export function recommendedRecipe( state: InventoryState, key: string, prefs: CharacterPreferences ): RecipeDef | null {

    const options = [ ...RECIPE_BY_KEY.values() ]
        .filter( r => ( r.food === key || r.ingredient === key ) && state.recipes.includes( r.key ) )
        .filter( r => quantityOf( state, r.food ) > 0 && quantityOf( state, r.ingredient ) > 0 )
        .sort( ( a, b ) => recipeXp( b, prefs ) - recipeXp( a, prefs ) );

    return options[0] ?? null;

}

/** How many times a recipe can be cooked with the current stock. */
export const cookableCount = ( state: InventoryState, recipe: RecipeDef ) =>
    state.recipes.includes( recipe.key ) ? Math.min( quantityOf( state, recipe.food ), quantityOf( state, recipe.ingredient ) ) : 0;
