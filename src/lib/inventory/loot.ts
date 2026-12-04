/**
 * Loot of a completed task (docs/inventory-system.md "Loot"). Pure, with an injectable RNG.
 *
 *  - performance: `lootFoodCount` basic foods; each is a preferred food with the performance chance
 *    (time × project streak × task streak × AI factors ÷ their maxima), else a neutral/disliked one
 *  - effort: `lootIngredientCount` ingredients; each fits an owned recipe with the AI effort chance
 *    ((attempt + seriousness) ÷ their maxima; no AI → `noAiIngredientChance`)
 *  - time: the time bonus (time factor - 1) accumulates; every `timeBonusPerChoice` → mailbox choice
 *  - project streak: every 5th day a discovery, every 10th an enhancement
 *  - daily task streak: every 2nd task a recipe, every 4th a recipe + an ingredient
 * Then the special-case rules (duplicates, holding limits) are applied by `resolveGrants`.
 */

import { RUBRIC } from "@/lib/journey/analysis";
import { REWARD_CONFIG } from "@/lib/rewards/config";
import type { RewardFactors } from "@/lib/rewards/engine";
import { INVENTORY_CONFIG } from "./config";
import {
    DISCOVERIES, DISCOVERY_BY_KEY, ENHANCEMENT_BY_KEY, ENHANCEMENTS, FOODS, INGREDIENTS, RECIPE_BY_KEY, RECIPES,
    type EnhancementRarity,
} from "./catalog";
import type { TaskEffectUse } from "./effects";
import { recipeXp } from "./feeding";
import { addItem, cloneState, decayAllSaturation, quantityOf, type CharacterPreferences, type InventoryState } from "./state";

export type Rng = () => number;

/** Deterministic RNG for tests and the test panel (mulberry32). */
export function seededRng( seed: number ): Rng {

    let a = seed >>> 0;
    return () => {
        a = ( a + 0x6D2B79F5 ) >>> 0;
        let t = a;
        t = Math.imul( t ^ ( t >>> 15 ), t | 1 );
        t ^= t + Math.imul( t ^ ( t >>> 7 ), t | 61 );
        return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;
    };

}

const pick = <T>( list: readonly T[], rng: Rng ): T => list[ Math.min( list.length - 1, Math.floor( rng() * list.length ) ) ];
const clamp01 = ( x: number ) => Math.min( 1, Math.max( 0, Number.isFinite( x ) ? x : 0 ) );

export type LootSource =
    | "performance_food"
    | "effort_ingredient"
    | "streak_discovery"
    | "streak_enhancement"
    | "daily_recipe"
    | "daily_ingredient"
    | "duplicate_discovery";

export const LOOT_SOURCE_LABEL: Record<LootSource, string> = {
    performance_food: "タスクの成果",
    effort_ingredient: "AI評価（挑戦・真剣さ）",
    streak_discovery: "連続日数ボーナス",
    streak_enhancement: "連続日数ボーナス",
    daily_recipe: "今日の連続タスク",
    daily_ingredient: "今日の連続タスク",
    duplicate_discovery: "重複した発見",
};

export type GrantKind = "food" | "ingredient" | "recipe" | "discovery" | "enhancement";

export interface LootRoll {
    /** Chance of the good outcome (0..1). */
    chance: number;
    hit: boolean;
}

export interface RawGrant {
    kind: GrantKind;
    key: string;
    source: LootSource;
    roll?: LootRoll;
    /** Streak / daily milestone that produced it. */
    milestone?: number;
    rarity?: EnhancementRarity;
}

export type GrantOutcome =
    /** Added to the stock. */
    | "added"
    /** Added, but its discovery is missing (can't be used yet). */
    | "added_locked"
    /** Recipe / discovery unlocked. */
    | "unlocked"
    /** Duplicate recipe turned into XP. */
    | "converted_xp"
    /** Duplicate discovery turned into its enhancement (see the following grant). */
    | "converted_enhancement"
    /** Enhancement over its holding limit: a food pick went to the mailbox. */
    | "overflow";

export interface ResolvedGrant extends RawGrant {
    outcome: GrantOutcome;
    /** converted_xp: XP added to this task. */
    xp?: number;
    /** overflow: foods to pick in the mailbox. */
    picks?: number;
}

export type MailboxReason = "time_bonus" | "enhancement_overflow" | "test";

export interface MailboxDraft {
    kind: "pick_food" | "pick_recipe_or_discovery";
    payload: { count: number; reason: MailboxReason; item?: string };
}

export interface LootChances {
    food: number;
    ingredient: number;
    /** Where the ingredient chance came from. */
    ingredientBasis: "ai" | "no_ai";
}

/** Stored in `records.loot` and shown on task_complete / journey. Never recomputed. */
export interface TaskLoot {
    version: number;
    chances: LootChances;
    grants: ResolvedGrant[];
    /** XP from duplicate recipes, included in the task's xp_change. */
    bonusXp: number;
    mailbox: MailboxDraft[];
    timeBonus: { before: number; gained: number; after: number; choices: number; per: number };
    streak: { before: number; after: number };
    /** Today's task streak including this task. */
    dailyStreak: number;
    /** Task XP boosts used by this task. */
    effects: TaskEffectUse[];
    /** Saturation removed from every category by this task. */
    saturationDecay: number;
}

/** Highest possible value of each performance factor (base XP cancels out). */
export function maxPerformanceProduct( c = REWARD_CONFIG ) {

    return ( 1 + c.timeBonusWeight * c.timeRatioCap ) * ( 1 + c.projectStreakMaxBonus ) * ( 1 + c.taskStreakMaxBonus ) * ( 1 + c.aiScoreMaxBonus );

}

export function computeLootChances( factors: Pick<RewardFactors, "timeFactor" | "projectStreakFactor" | "taskStreakFactor" | "aiFactor">, rubric: { attempt: number; seriousness: number } | null ): LootChances {

    const product = factors.timeFactor * factors.projectStreakFactor * factors.taskStreakFactor * factors.aiFactor;
    const food = clamp01( product / maxPerformanceProduct() );

    if( !rubric ) return { food, ingredient: clamp01( INVENTORY_CONFIG.noAiIngredientChance ), ingredientBasis: "no_ai" };

    const ingredient = clamp01( ( rubric.attempt + rubric.seriousness ) / ( RUBRIC.attempt.max + RUBRIC.seriousness.max ) );
    return { food, ingredient, ingredientBasis: "ai" };

}

export interface LootRollInput {
    state: InventoryState;
    prefs: CharacterPreferences;
    chances: LootChances;
    /** Effective project streak before / after this task. */
    streakBefore: number;
    streakAfter: number;
    /** Today's task streak including this task. */
    dailyStreak: number;
    rng: Rng;
}

/** Multiples of `every` in (before, after]. */
function milestonesBetween( before: number, after: number, every: number ): number[] {

    const out: number[] = [];
    if( every <= 0 ) return out;
    for( let m = ( Math.floor( Math.max( 0, before ) / every ) + 1 ) * every; m <= after; m += every ) out.push( m );
    return out;

}

/** Rolls the raw grants (before the special-case rules). */
export function rollTaskLoot( { state, prefs, chances, streakBefore, streakAfter, dailyStreak, rng }: LootRollInput ): RawGrant[] {

    const c = INVENTORY_CONFIG;
    const grants: RawGrant[] = [];

    const discovered = new Set( state.discoveries );

    // -- project streak milestones --
    for( const m of milestonesBetween( streakBefore, streakAfter, c.streakDiscoveryEvery ) ) {
        const undiscovered = DISCOVERIES.filter( d => !discovered.has( d.key ) );
        const d = pick( undiscovered.length ? undiscovered : DISCOVERIES, rng );
        discovered.add( d.key );
        grants.push( { kind: "discovery", key: d.key, source: "streak_discovery", milestone: m } );
    }

    for( const m of milestonesBetween( streakBefore, streakAfter, c.streakEnhancementEvery ) ) {
        const rarity: EnhancementRarity = rng() < c.rarityDropRate.standard ? "standard" : "rare";
        const ofRarity = ENHANCEMENTS.filter( e => e.rarity === rarity );
        const usable = ofRarity.filter( e => discovered.has( e.discovery ) );
        const e = pick( usable.length ? usable : ofRarity, rng );
        grants.push( { kind: "enhancement", key: e.key, source: "streak_enhancement", milestone: m, rarity } );
    }

    // -- daily task streak --
    if( dailyStreak > 0 && dailyStreak % c.dailyRecipeIngredientEvery === 0 ) {
        grants.push( { kind: "recipe", key: pick( RECIPES, rng ).key, source: "daily_recipe", milestone: dailyStreak } );
        grants.push( { kind: "ingredient", key: pick( INGREDIENTS, rng ).key, source: "daily_ingredient", milestone: dailyStreak } );
    }
    else if( dailyStreak > 0 && dailyStreak % c.dailyRecipeEvery === 0 ) {
        grants.push( { kind: "recipe", key: pick( RECIPES, rng ).key, source: "daily_recipe", milestone: dailyStreak } );
    }

    // -- performance: basic foods --
    const preferred = FOODS.filter( f => prefs.preferred.includes( f.key ) );
    const others = FOODS.filter( f => !prefs.preferred.includes( f.key ) );

    for( let i = 0; i < c.lootFoodCount; i++ ) {
        const hit = rng() < chances.food;
        const pool = hit ? preferred : others;
        const food = pick( pool.length ? pool : FOODS, rng );
        grants.push( { kind: "food", key: food.key, source: "performance_food", roll: { chance: chances.food, hit } } );
    }

    // -- effort: supplementary ingredients --
    const ownedRecipes = new Set( [ ...state.recipes, ...grants.filter( g => g.kind === "recipe" ).map( g => g.key ) ] );
    const heldFoods = new Set( [ ...FOODS.filter( f => quantityOf( state, f.key ) > 0 ).map( f => f.key ), ...grants.filter( g => g.kind === "food" ).map( g => g.key ) ] );

    const fitting = [ ...new Set( RECIPES.filter( r => ownedRecipes.has( r.key ) ).map( r => r.ingredient ) ) ];
    const pairing = [ ...new Set( RECIPES.filter( r => heldFoods.has( r.food ) ).map( r => r.ingredient ) ) ];
    const goodPool = fitting.length ? fitting : pairing;

    for( let i = 0; i < c.lootIngredientCount; i++ ) {
        const hit = rng() < chances.ingredient;
        const key = hit && goodPool.length ? pick( goodPool, rng ) : pick( INGREDIENTS, rng ).key;
        grants.push( { kind: "ingredient", key, source: "effort_ingredient", roll: { chance: chances.ingredient, hit } } );
    }

    return grants;

}

/**
 * Applies grants with the special-case rules:
 *  1. an enhancement without its discovery is stored but can't be used (added_locked)
 *  2. a duplicate discovery becomes its enhancement
 *  3. a duplicate recipe becomes the XP the recipe gives
 *  4. an enhancement over its holding limit becomes a mailbox food pick (standard 1, rare 2)
 */
export function resolveGrants( state: InventoryState, grants: readonly RawGrant[], prefs: CharacterPreferences ): { state: InventoryState; grants: ResolvedGrant[]; bonusXp: number; mailbox: MailboxDraft[] } {

    const next = cloneState( state );
    const resolved: ResolvedGrant[] = [];
    const mailbox: MailboxDraft[] = [];
    let bonusXp = 0;

    const addEnhancement = ( grant: RawGrant ) => {
        const def = ENHANCEMENT_BY_KEY.get( grant.key );
        if( !def ) return;
        if( quantityOf( next, def.key ) >= def.maxHold ) {
            const picks = INVENTORY_CONFIG.overflowFoodPicks[def.rarity];
            mailbox.push( { kind: "pick_food", payload: { count: picks, reason: "enhancement_overflow", item: def.key } } );
            resolved.push( { ...grant, rarity: def.rarity, outcome: "overflow", picks } );
            return;
        }
        addItem( next, def.key, 1 );
        resolved.push( { ...grant, rarity: def.rarity, outcome: next.discoveries.includes( def.discovery ) ? "added" : "added_locked" } );
    };

    for( const grant of grants ) {

        switch( grant.kind ) {

            case "food":
            case "ingredient":
                addItem( next, grant.key, 1 );
                resolved.push( { ...grant, outcome: "added" } );
                break;

            case "recipe": {
                const recipe = RECIPE_BY_KEY.get( grant.key );
                if( !recipe ) break;
                if( next.recipes.includes( recipe.key ) ) {
                    const xp = recipeXp( recipe, prefs );
                    bonusXp += xp;
                    resolved.push( { ...grant, outcome: "converted_xp", xp } );
                }
                else {
                    next.recipes.push( recipe.key );
                    resolved.push( { ...grant, outcome: "unlocked" } );
                }
                break;
            }

            case "discovery": {
                const discovery = DISCOVERY_BY_KEY.get( grant.key );
                if( !discovery ) break;
                if( next.discoveries.includes( discovery.key ) ) {
                    resolved.push( { ...grant, outcome: "converted_enhancement" } );
                    addEnhancement( { kind: "enhancement", key: discovery.enhancement, source: "duplicate_discovery", milestone: grant.milestone } );
                }
                else {
                    next.discoveries.push( discovery.key );
                    resolved.push( { ...grant, outcome: "unlocked" } );
                }
                break;
            }

            case "enhancement":
                addEnhancement( grant );
                break;

        }

    }

    return { state: next, grants: resolved, bonusXp, mailbox };

}

export interface TaskLootInput extends Omit<LootRollInput, "chances"> {
    factors: Pick<RewardFactors, "timeFactor" | "projectStreakFactor" | "taskStreakFactor" | "aiFactor">;
    /** AI rubric parts (null = no AI analysis). */
    rubric: { attempt: number; seriousness: number } | null;
    /** Task XP boosts used by this task (already removed from `state`). */
    effects?: TaskEffectUse[];
}

/** Everything a completed task does to the inventory. Returns the new state and the snapshot. */
export function buildTaskLoot( input: TaskLootInput ): { state: InventoryState; loot: TaskLoot } {

    const c = INVENTORY_CONFIG;
    const chances = computeLootChances( input.factors, input.rubric );

    const raw = rollTaskLoot( { ...input, chances } );
    const resolved = resolveGrants( input.state, raw, input.prefs );
    const state = resolved.state;
    const mailbox = [ ...resolved.mailbox ];

    // time bonus accumulator
    const before = state.timeBonus;
    const gained = Math.max( 0, input.factors.timeFactor - 1 );
    let after = before + gained;
    const choices = Math.floor( ( after + 1e-9 ) / c.timeBonusPerChoice );
    after = Math.max( 0, after - choices * c.timeBonusPerChoice );
    state.timeBonus = Math.round( after * 10000 ) / 10000;
    for( let i = 0; i < choices; i++ ) mailbox.push( { kind: "pick_recipe_or_discovery", payload: { count: 1, reason: "time_bonus" } } );

    decayAllSaturation( state, c.saturationDecayPerTask );

    return {
        state,
        loot: {
            version: c.lootVersion,
            chances,
            grants: resolved.grants,
            bonusXp: resolved.bonusXp,
            mailbox,
            timeBonus: { before, gained, after: state.timeBonus, choices, per: c.timeBonusPerChoice },
            streak: { before: input.streakBefore, after: input.streakAfter },
            dailyStreak: input.dailyStreak,
            effects: input.effects ?? [],
            saturationDecay: c.saturationDecayPerTask,
        },
    };

}

/** Narrow a `records.loot` value (null for records before the inventory system). */
export function asTaskLoot( value: unknown ): TaskLoot | null {

    if( !value || typeof value !== "object" ) return null;
    const v = value as Partial<TaskLoot>;
    return typeof v.version === "number" && Array.isArray( v.grants ) && v.chances && v.timeBonus ? v as TaskLoot : null;

}
