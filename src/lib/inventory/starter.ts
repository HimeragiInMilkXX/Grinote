/** Starter pack given once when the project tutorial is finished (replaces the old fixed resources). */

import { INVENTORY_CONFIG } from "./config";
import { FOODS, INGREDIENTS, RECIPES } from "./catalog";
import type { Rng } from "./loot";
import { addItem, cloneState, type CharacterPreferences, type InventoryState } from "./state";

export function applyStarterPack( state: InventoryState, prefs: CharacterPreferences, rng: Rng ): { state: InventoryState; granted: { key: string; qty: number }[] } | null {

    if( state.starterGiven ) return null;

    const next = cloneState( state );
    const granted: { key: string; qty: number }[] = [];
    const take = ( key: string ) => { addItem( next, key, 1 ); const g = granted.find( x => x.key === key ); if( g ) g.qty++; else granted.push( { key, qty: 1 } ); };

    // a preferred food first, so the first feeding shows the happy reaction
    const preferred = FOODS.filter( f => prefs.preferred.includes( f.key ) );
    for( let i = 0; i < INVENTORY_CONFIG.starterPack.foods; i++ ) {
        const pool = i === 0 && preferred.length ? preferred : FOODS;
        take( pool[ Math.floor( rng() * pool.length ) % pool.length ].key );
    }

    // ingredients that pair with the foods just given
    const pairing = RECIPES.filter( r => granted.some( g => g.key === r.food ) ).map( r => r.ingredient );
    for( let i = 0; i < INVENTORY_CONFIG.starterPack.ingredients; i++ ) {
        const pool = pairing.length ? pairing : INGREDIENTS.map( x => x.key );
        take( pool[ Math.floor( rng() * pool.length ) % pool.length ] );
    }

    next.starterGiven = true;
    return { state: next, granted };

}
