"use server";

/**
 * Server actions of the inventory (character page, task_complete, mailbox, tree badges, navbar).
 * Every write goes through commitInventoryChange (optimistic version check, retries).
 */

import { createActionClient } from "@/utils/supabase/actions";
import { createClient, requireUser } from "@/utils/supabase/server";
import { FOOD_CATEGORY_KEYS, ENHANCEMENT_BY_KEY, type FoodCategory } from "./catalog";
import { activeEffects, applyEnhancement, type ActiveEffectView } from "./effects";
import { describeInventoryError, InventoryError } from "./errors";
import { applyFeed, type FeedReaction, type FeedRequest, type FeedUnit } from "./feeding";
import { applyClaim, type MailboxClaim, type MailboxItem } from "./mailbox";
import { loadInventoryView, loadInventorySummary, loadUnclaimedMailbox, type InventoryView } from "./data";
import { commitInventoryChange, loadStreakStatus, todayKeyOf } from "./server";
import { applyStarterPack } from "./starter";

export type InventoryActionResult<T = object> =
    | ( { ok: true; view: InventoryView } & T )
    | { ok: false; message: string; view?: InventoryView };

async function viewFor( projectId: string ) {

    const supabase = await createClient();
    const user = await requireUser( supabase );
    return loadInventoryView( supabase, projectId, user.id );

}

async function fail( projectId: string, error: unknown ): Promise<{ ok: false; message: string; view?: InventoryView }> {

    if( !( error instanceof InventoryError ) ) console.error( "inventory action", error );
    let view: InventoryView | undefined;
    try { view = await viewFor( projectId ); } catch { /* the message matters more */ }
    return { ok: false, message: describeInventoryError( error ), view };

}

export async function getInventoryView( projectId: string ): Promise<InventoryView> {

    return viewFor( projectId );

}

export interface FeedOutcome {
    xpGained: number;
    xp: { before: number; after: number; levelAfter: number } | null;
    units: FeedUnit[];
    reaction: FeedReaction;
}

export async function feedItem( projectId: string, req: FeedRequest, expectedCharacterId: string ): Promise<InventoryActionResult<{ feed: FeedOutcome }>> {

    try {
        const supabase = await createActionClient();
        const user = await requireUser( supabase );

        const result = await commitInventoryChange( supabase, { projectId, userId: user.id }, ( { state, project } ) => {
            if( project.character.id !== expectedCharacterId ) {
                throw new InventoryError( "conflict", "アクティブなキャラクターが変わりました。キャラクターを確認して、もう一度お試しください。" );
            }
            const fed = applyFeed( state, { kind: req.kind, key: String( req.key ), quantity: Math.floor( Number( req.quantity ) ) }, project.prefs );
            return {
                state: fed.state,
                xp: fed.totalXp,
                events: [ { kind: "feed", xp: fed.totalXp, payload: { kind: req.kind, key: req.key, quantity: fed.units.length, consumed: fed.consumed, units: fed.units, reaction: fed.reaction } } ],
                value: fed,
            };
        } );

        return {
            ok: true,
            view: await loadInventoryView( supabase, projectId, user.id ),
            feed: { xpGained: result.value.totalXp, xp: result.xp, units: result.value.units, reaction: result.value.reaction },
        };
    }
    catch( e ) { return fail( projectId, e ); }

}

export async function consumeEnhancement( projectId: string, key: string, category?: FoodCategory | null ): Promise<InventoryActionResult<{ summary: string }>> {

    try {
        if( !ENHANCEMENT_BY_KEY.has( key ) ) throw new InventoryError( "unknown_item" );
        if( category && !FOOD_CATEGORY_KEYS.includes( category ) ) throw new InventoryError( "category_required" );

        const supabase = await createActionClient();
        const user = await requireUser( supabase );

        const result = await commitInventoryChange( supabase, { projectId, userId: user.id }, async ( { state, project, now } ) => {
            const streak = await loadStreakStatus( supabase, project, state, { now } );
            const used = applyEnhancement( state, key, { streak, now, todayKey: todayKeyOf( now ) }, { category: category ?? undefined } );
            // a streak restore changes the effective streak: keep projects.streak in step
            // (not while the test panel overrides the streak)
            const restored = typeof used.detail.amount === "number" && !state.debug?.streak ? streak.current + used.detail.amount : undefined;
            return {
                state: used.state,
                streak: restored,
                events: [ { kind: "use_enhancement", payload: { key, summary: used.summary, ...used.detail } } ],
                value: used.summary,
            };
        } );

        return { ok: true, view: await loadInventoryView( supabase, projectId, user.id ), summary: result.value };
    }
    catch( e ) { return fail( projectId, e ); }

}

export async function claimMailboxItem( projectId: string, itemId: number, claim: MailboxClaim ): Promise<InventoryActionResult<{ summary: string }>> {

    try {
        const supabase = await createActionClient();
        const user = await requireUser( supabase );

        const result = await commitInventoryChange( supabase, { projectId, userId: user.id }, async ( { state } ) => {
            const unclaimed = await loadUnclaimedMailbox( supabase, projectId );
            const item = unclaimed.find( m => m.id === Number( itemId ) );
            if( !item ) throw new InventoryError( "already_claimed" );
            const claimed = applyClaim( state, item, claim );
            return {
                state: claimed.state,
                claim: { id: item.id, claim: { ...claim, granted: claimed.granted } },
                events: [ { kind: "claim", payload: { mailboxId: item.id, mailboxKind: item.kind, reason: item.payload.reason, granted: claimed.granted, summary: claimed.summary }, record_id: item.record_id } ],
                value: claimed.summary,
            };
        } );

        return { ok: true, view: await loadInventoryView( supabase, projectId, user.id ), summary: result.value };
    }
    catch( e ) { return fail( projectId, e ); }

}

/** Unclaimed mailbox items (navbar red dot). Never throws. */
export async function getUnclaimedCount( projectId: string ): Promise<number> {

    try {
        const supabase = await createClient();
        await requireUser( supabase );
        return ( await loadUnclaimedMailbox( supabase, projectId ) ).length;
    }
    catch { return 0; }

}

/** Unclaimed mailbox items of one record (task_complete pending rewards). */
export async function getRecordMailbox( projectId: string, recordId: number ): Promise<MailboxItem[]> {

    const supabase = await createClient();
    await requireUser( supabase );
    return ( await loadUnclaimedMailbox( supabase, projectId ) ).filter( m => m.record_id === Number( recordId ) );

}

/** Active effects for the tree page badges. Never throws. */
export async function getActiveEffects( projectId: string ): Promise<ActiveEffectView[]> {

    const supabase = await createClient();
    const user = await requireUser( supabase ).catch( () => null );
    if( !user ) return [];
    const summary = await loadInventorySummary( supabase, projectId, user.id );
    return summary ? activeEffects( summary.state ) : [];

}

/** Gives the starter pack once (end of the project tutorial). Never throws. */
export async function grantStarterPack( projectId: string ): Promise<void> {

    try {
        const supabase = await createActionClient();
        const user = await requireUser( supabase );
        await commitInventoryChange( supabase, { projectId, userId: user.id }, ( { state, project } ) => {
            const starter = applyStarterPack( state, project.prefs, Math.random );
            if( !starter ) return { state, value: null };
            return { state: starter.state, events: [ { kind: "starter", payload: { granted: starter.granted } } ], value: starter.granted };
        } );
    }
    catch( e ) { console.error( "grantStarterPack", e ); }

}
