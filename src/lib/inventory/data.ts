import "server-only";

/** Read model of the inventory for pages and client refreshes (never throws for a missing row). */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProjectCharacter } from "@/lib/character/roster";
import type { StreakStatus } from "@/lib/rewards/streaks";
import { INVENTORY_CONFIG } from "./config";
import { ENHANCEMENTS } from "./catalog";
import { restoreAmount } from "./effects";
import type { MailboxItem } from "./mailbox";
import { loadDailyTaskStreak, loadInventory, loadStreakStatus, todayKeyOf } from "./server";
import type { CharacterPreferences, InventoryState } from "./state";
import { isTestPanelEnabled } from "./test-panel";

export interface InventoryEventRow {
    id: number;
    kind: "loot" | "feed" | "use_enhancement" | "claim" | "starter" | "test";
    payload: Record<string, unknown>;
    xp: number;
    record_id: number | null;
    created_at: string;
}

export interface InventoryView {
    projectId: string;
    state: InventoryState;
    version: number;
    prefs: CharacterPreferences;
    characterXp: number;
    roster: ProjectCharacter[];
    streak: StreakStatus;
    dailyStreak: number;
    mailbox: MailboxItem[];
    history: InventoryEventRow[];
    /** Days a restore item would give back right now (0 = can't be used). */
    restoreAmounts: Record<string, number>;
    now: string;
    todayKey: string;
    testPanel: boolean;
}

export async function loadUnclaimedMailbox( supabase: SupabaseClient, projectId: string ): Promise<MailboxItem[]> {

    const { data, error } = await supabase
        .from( "reward_mailbox" )
        .select( "id, kind, payload, record_id, created_at" )
        .eq( "project_id", projectId )
        .is( "claimed_at", null )
        .order( "created_at", { ascending: true } );

    if( error ) throw new Error( error.message );
    return ( data ?? [] ) as MailboxItem[];

}

export async function loadInventoryHistory( supabase: SupabaseClient, projectId: string, limit = INVENTORY_CONFIG.historyLimit ): Promise<InventoryEventRow[]> {

    const { data, error } = await supabase
        .from( "inventory_events" )
        .select( "id, kind, payload, xp, record_id, created_at" )
        .eq( "project_id", projectId )
        .order( "created_at", { ascending: false } )
        .limit( limit );

    if( error ) throw new Error( error.message );
    return ( data ?? [] ) as InventoryEventRow[];

}

export async function loadInventoryView( supabase: SupabaseClient, projectId: string, userId: string ): Promise<InventoryView> {

    const now = new Date();
    const { project, state, version } = await loadInventory( supabase, projectId, userId, now );

    const [ streak, dailyStreak, mailbox, history ] = await Promise.all( [
        loadStreakStatus( supabase, project, state, { now } ),
        loadDailyTaskStreak( supabase, projectId, now ),
        loadUnclaimedMailbox( supabase, projectId ),
        loadInventoryHistory( supabase, projectId ),
    ] );

    const restoreAmounts = Object.fromEntries( ENHANCEMENTS.filter( e => e.effect.kind === "streak_restore" ).map( e => [ e.key, restoreAmount( e, streak ) ] ) );

    return {
        projectId, state, version, prefs: project.prefs, characterXp: Number( project.character.growth_xp ),
        roster: project.roster,
        streak, dailyStreak, mailbox, history, restoreAmounts,
        now: now.toISOString(), todayKey: todayKeyOf( now ), testPanel: isTestPanelEnabled(),
    };

}

/** Small summary for the dashboard, tree badges and the navbar (never throws). */
export async function loadInventorySummary( supabase: SupabaseClient, projectId: string, userId: string ) {

    try {
        const now = new Date();
        const { project, state } = await loadInventory( supabase, projectId, userId, now );
        const [ streak, dailyStreak, mailbox ] = await Promise.all( [
            loadStreakStatus( supabase, project, state, { now } ),
            loadDailyTaskStreak( supabase, projectId, now ),
            loadUnclaimedMailbox( supabase, projectId ),
        ] );
        return { state, streak, dailyStreak, unclaimed: mailbox.length };
    }
    catch( e ) {
        console.error( "loadInventorySummary", e );
        return null;
    }

}
