/**
 * Enhancement items: who can use them, what they do, and the task XP boosts they leave behind.
 * Pure; the server action and the confirm dialog share `enhancementBlock`.
 */

import type { StreakStatus } from "@/lib/rewards/streaks";
import { INVENTORY_CONFIG } from "./config";
import { DISCOVERY_BY_KEY, ENHANCEMENT_BY_KEY, ENHANCEMENTS, FOOD_CATEGORY_KEYS, FOOD_CATEGORIES, type EnhancementDef, type FoodCategory } from "./catalog";
import { InventoryError, type InventoryErrorCode } from "./errors";
import { addItem, cloneState, quantityOf, type InventoryState } from "./state";

export interface EnhancementContext {
    /** Streak status (needed by streak restores). */
    streak: StreakStatus | null;
    now: Date;
    /** Today's day key (REWARD_DAY_TIMEZONE). */
    todayKey: string;
}

/** Restorable days for a streak restore item (0 = none). */
export function restoreAmount( def: EnhancementDef, streak: StreakStatus | null ): number {

    if( def.effect.kind !== "streak_restore" || !streak ) return 0;
    if( !streak.anchorKey || streak.restored || streak.lost < INVENTORY_CONFIG.streakRestoreMinLost ) return 0;
    return Math.max( 1, Math.round( streak.lost * def.effect.ratio ) );

}

/**
 * Why an enhancement can't be used right now (null = usable). `ignoreStock` checks only the
 * rules (the dialog shows the stock separately).
 */
export function enhancementBlock( state: InventoryState, key: string, streak: StreakStatus | null, opts: { ignoreStock?: boolean } = {} ): InventoryErrorCode | null {

    const def = ENHANCEMENT_BY_KEY.get( key );
    if( !def ) return "unknown_item";
    if( !opts.ignoreStock && quantityOf( state, key ) < 1 ) return "not_enough";
    if( !state.discoveries.includes( def.discovery ) ) return "undiscovered";

    switch( def.effect.kind ) {
        case "reset_saturation_one":
        case "reset_saturation_all":
            return FOOD_CATEGORY_KEYS.some( c => state.saturation[c].value > 0 || state.saturation[c].progress > 0 ) ? null : "nothing_to_reset";
        case "task_xp_boost":
        case "preference_shift":
            return state.effects[key] ? "effect_active" : null;
        case "streak_restore":
            if( !streak?.anchorKey || streak.lost < INVENTORY_CONFIG.streakRestoreMinLost ) return "no_streak_loss";
            if( streak.restored ) return "streak_already_restored";
            return null;
    }

}

export interface EnhancementResult {
    state: InventoryState;
    /** Short Japanese description of what happened (history, toast). */
    summary: string;
    detail: Record<string, unknown>;
}

export function applyEnhancement( state: InventoryState, key: string, ctx: EnhancementContext, opts: { category?: FoodCategory } = {} ): EnhancementResult {

    const block = enhancementBlock( state, key, ctx.streak );
    if( block ) throw new InventoryError( block );

    const def = ENHANCEMENT_BY_KEY.get( key )!;
    const next = cloneState( state );
    addItem( next, key, -1 );

    const at = ctx.now.toISOString();

    switch( def.effect.kind ) {

        case "reset_saturation_one": {
            const category = opts.category;
            if( !category || !FOOD_CATEGORY_KEYS.includes( category ) ) throw new InventoryError( "category_required" );
            const s = next.saturation[category];
            if( s.value <= 0 && s.progress <= 0 ) throw new InventoryError( "nothing_to_reset" );
            const before = s.value;
            next.saturation[category] = { value: 0, progress: 0 };
            return { state: next, summary: `${FOOD_CATEGORIES[category].name}の満腹度を0にした（${before}→0）`, detail: { category, before } };
        }

        case "reset_saturation_all": {
            const before = Object.fromEntries( FOOD_CATEGORY_KEYS.map( c => [ c, next.saturation[c].value ] ) );
            for( const c of FOOD_CATEGORY_KEYS ) next.saturation[c] = { value: 0, progress: 0 };
            return { state: next, summary: "すべての満腹度を0にした", detail: { before } };
        }

        case "task_xp_boost":
            next.effects[key] = { remaining: def.effect.tasks, activatedAt: at };
            return { state: next, summary: `次の${def.effect.tasks}タスクの獲得XP +${Math.round( def.effect.bonus * 100 )}%`, detail: { tasks: def.effect.tasks, bonus: def.effect.bonus } };

        case "preference_shift":
            next.effects[key] = { remaining: def.effect.feeds, activatedAt: at };
            return { state: next, summary: def.description, detail: { feeds: def.effect.feeds } };

        case "streak_restore": {
            const amount = restoreAmount( def, ctx.streak );
            next.streakRestores = [ ...next.streakRestores, { anchorKey: ctx.streak!.anchorKey!, amount, item: key, usedAt: at, usedOnKey: ctx.todayKey } ].slice( -20 );
            return { state: next, summary: `途切れた連続${ctx.streak!.lost}日のうち${amount}日を取り戻した`, detail: { lost: ctx.streak!.lost, amount } };
        }

    }

}

export interface TaskEffectUse { key: string; bonus: number; remainingAfter: number }

/**
 * Uses one charge of every active task XP boost (called once per completed task).
 * Factor = 1 + sum of active bonuses (different boosts coexist; the same one can't stack).
 */
export function consumeTaskEffects( state: InventoryState ): { state: InventoryState; factor: number; used: TaskEffectUse[] } {

    const next = cloneState( state );
    const used: TaskEffectUse[] = [];

    for( const def of ENHANCEMENTS ) {
        if( def.effect.kind !== "task_xp_boost" ) continue;
        const effect = next.effects[def.key];
        if( !effect || effect.remaining <= 0 ) continue;
        effect.remaining -= 1;
        used.push( { key: def.key, bonus: def.effect.bonus, remainingAfter: effect.remaining } );
        if( effect.remaining <= 0 ) delete next.effects[def.key];
    }

    return { state: next, factor: 1 + used.reduce( ( s, u ) => s + u.bonus, 0 ), used };

}

export interface ActiveEffectView {
    key: string;
    name: string;
    description: string;
    remaining: number;
    unit: "タスク" | "回";
    activatedAt: string;
}

/** Active effects for badges (tree page, character page). */
export function activeEffects( state: InventoryState ): ActiveEffectView[] {

    return ENHANCEMENTS.flatMap( def => {
        const e = state.effects[def.key];
        if( !e || e.remaining <= 0 ) return [];
        return [ {
            key: def.key, name: def.name, description: def.description, remaining: e.remaining,
            unit: def.effect.kind === "task_xp_boost" ? "タスク" as const : "回" as const,
            activatedAt: e.activatedAt,
        } ];
    } );

}

/** Discovery name needed by an enhancement. */
export const discoveryNameFor = ( def: EnhancementDef ) => DISCOVERY_BY_KEY.get( def.discovery )?.name ?? def.discovery;
