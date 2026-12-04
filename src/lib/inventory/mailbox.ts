/**
 * Reward mailbox (`reward_mailbox`): rewards that need a choice. Unclaimed items stay until the
 * user picks; the navbar shows a red dot on the character icon while any are waiting.
 *  - pick_food: choose `count` basic foods (enhancement overflow)
 *  - pick_recipe_or_discovery: choose one recipe or discovery not owned yet (time bonus);
 *    when everything is owned it becomes `exhaustedChoiceFoodPicks` foods
 */

import { INVENTORY_CONFIG } from "./config";
import { DISCOVERIES, DISCOVERY_BY_KEY, FOOD_BY_KEY, RECIPE_BY_KEY, RECIPES, itemName, type ItemKind } from "./catalog";
import { InventoryError } from "./errors";
import type { MailboxDraft, MailboxReason } from "./loot";
import { addItem, cloneState, type InventoryState } from "./state";

export interface MailboxItem {
    id: number;
    kind: MailboxDraft[ "kind" ];
    payload: MailboxDraft[ "payload" ];
    record_id: number | null;
    created_at: string;
}

export type MailboxClaim =
    | { type: "foods"; keys: string[] }
    | { type: "recipe"; key: string }
    | { type: "discovery"; key: string };

export type ClaimOptions =
    | { mode: "foods"; count: number }
    | { mode: "recipe_or_discovery"; recipes: string[]; discoveries: string[] };

export const MAILBOX_REASON_LABEL: Record<MailboxReason, string> = {
    time_bonus: "時間ボーナスが貯まった",
    enhancement_overflow: "強化アイテムが上限を超えた",
    test: "テスト",
};

export function claimOptions( item: Pick<MailboxItem, "kind" | "payload">, state: InventoryState ): ClaimOptions {

    if( item.kind === "pick_food" ) return { mode: "foods", count: Math.max( 1, Math.floor( item.payload.count || 1 ) ) };

    const recipes = RECIPES.filter( r => !state.recipes.includes( r.key ) ).map( r => r.key );
    const discoveries = DISCOVERIES.filter( d => !state.discoveries.includes( d.key ) ).map( d => d.key );

    if( !recipes.length && !discoveries.length ) return { mode: "foods", count: INVENTORY_CONFIG.exhaustedChoiceFoodPicks };

    return { mode: "recipe_or_discovery", recipes, discoveries };

}

export interface ClaimResult {
    state: InventoryState;
    granted: { kind: ItemKind; key: string; qty: number }[];
    summary: string;
}

export function applyClaim( state: InventoryState, item: Pick<MailboxItem, "kind" | "payload">, claim: MailboxClaim ): ClaimResult {

    const options = claimOptions( item, state );
    const next = cloneState( state );

    if( options.mode === "foods" ) {
        if( claim.type !== "foods" || !Array.isArray( claim.keys ) || claim.keys.length !== options.count || claim.keys.some( k => !FOOD_BY_KEY.has( k ) ) )
            throw new InventoryError( "bad_claim" );

        const counts = new Map<string, number>();
        for( const key of claim.keys ) counts.set( key, ( counts.get( key ) ?? 0 ) + 1 );
        for( const [ key, qty ] of counts ) addItem( next, key, qty );

        const granted = [ ...counts ].map( ( [ key, qty ] ) => ( { kind: "food" as const, key, qty } ) );
        return { state: next, granted, summary: granted.map( g => `${itemName( "food", g.key )}×${g.qty}` ).join( "、" ) };
    }

    if( claim.type === "recipe" && options.recipes.includes( claim.key ) && RECIPE_BY_KEY.has( claim.key ) ) {
        next.recipes.push( claim.key );
        return { state: next, granted: [ { kind: "recipe", key: claim.key, qty: 1 } ], summary: `レシピ「${itemName( "recipe", claim.key )}」` };
    }

    if( claim.type === "discovery" && options.discoveries.includes( claim.key ) && DISCOVERY_BY_KEY.has( claim.key ) ) {
        next.discoveries.push( claim.key );
        return { state: next, granted: [ { kind: "discovery", key: claim.key, qty: 1 } ], summary: `発見「${itemName( "discovery", claim.key )}」` };
    }

    throw new InventoryError( "bad_claim" );

}

export function mailboxTitle( item: Pick<MailboxItem, "kind" | "payload"> ): string {

    if( item.kind === "pick_food" ) return `好きな食べ物を${item.payload.count}つ選ぶ`;
    return "レシピか発見を1つ選ぶ";

}
