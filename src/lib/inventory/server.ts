import "server-only";
import { withoutRejectedSpontaneous } from "@/lib/spontaneous/rules";

/**
 * Server-side reads and the single write path of the inventory (outside task completion, which
 * writes it inside complete_task_with_reward). Every change: read state + version → pure change →
 * RPC commit_inventory (optimistic version / XP check) → retry on a conflict.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { activeCharacterOf, characterAward, type ProjectCharacter } from "@/lib/character/roster";
import { loadCharacterRoster } from "@/lib/character/roster-data";
import { createAdminClient } from "@/utils/supabase/admin";
import { normalizeWorkDays } from "@/lib/projects/work-days";
import { PROJECT_STREAK_LOOKBACK_DAYS, REWARD_DAY_TIMEZONE } from "@/lib/rewards/config";
import {
    addDaysToKey, analyzeStreak, computeTaskStreak, dateKeyInZone, startOfDayKey, type StreakStatus,
} from "@/lib/rewards/streaks";
import { InventoryError } from "./errors";
import type { MailboxDraft } from "./loot";
import { applyHourlyDecay, parseInventoryState, preferencesFromCharacter, type CharacterPreferences, type InventoryState } from "./state";
import { isTestPanelEnabled } from "./test-panel";

const MAX_ATTEMPTS = 3;

export interface InventoryEventDraft {
    kind: "loot" | "feed" | "use_enhancement" | "claim" | "starter" | "test";
    payload: Record<string, unknown>;
    xp?: number;
    record_id?: number | null;
}

export interface InventoryProject {
    id: string;
    user_id: string;
    character: ProjectCharacter;
    roster: ProjectCharacter[];
    created_at: string;
    work_days: number[];
    prefs: CharacterPreferences;
}

export interface LoadedInventory {
    project: InventoryProject;
    /** State with the hourly decay applied up to `now`. */
    state: InventoryState;
    version: number;
}

export async function loadInventory( supabase: SupabaseClient, projectId: string, userId: string, now = new Date() ): Promise<LoadedInventory> {

    const { data: project, error } = await supabase
        .from( "projects" )
        .select( "id, user_id, created_at, work_days" )
        .eq( "id", projectId ).eq( "user_id", userId )
        .single();

    if( error ) throw new Error( error.message );

    const [ { data: row, error: invError }, roster ] = await Promise.all( [
        supabase.from( "project_inventory" ).select( "state, version" ).eq( "project_id", projectId ).maybeSingle(),
        loadCharacterRoster( supabase, projectId, userId ),
    ] );

    if( invError ) throw new Error( invError.message );

    const character = activeCharacterOf( roster );

    return {
        project: {
            id: project.id,
            user_id: project.user_id,
            character,
            roster,
            created_at: project.created_at,
            work_days: normalizeWorkDays( project.work_days ),
            prefs: preferencesFromCharacter( character.characters ),
        },
        state: applyHourlyDecay( parseInventoryState( row?.state ), now ),
        version: Number( row?.version ) || 0,
    };

}

import { loadProjectPauses } from "@/lib/phases/status-data";
import { streakLookbackKey } from "@/lib/rewards/streaks";

export const todayKeyOf = ( now: Date ) => dateKeyInZone( now, REWARD_DAY_TIMEZONE );

/**
 * Streak status of a project (with restores). `extraDayKeys` adds days that count as completed
 * (the task being rewarded); `excludeRecordId` leaves that record out.
 */
export async function loadStreakStatus( supabase: SupabaseClient, project: Pick<InventoryProject, "id" | "created_at" | "work_days">, state: InventoryState, opts: { now?: Date; todayKey?: string; extraDayKeys?: string[]; excludeRecordId?: number } = {} ): Promise<StreakStatus> {

    const todayKey = opts.todayKey ?? todayKeyOf( opts.now ?? new Date() );
    const createdKey = dateKeyInZone( new Date( project.created_at ), REWARD_DAY_TIMEZONE );
    const pastEnd = addDaysToKey(todayKey, 1);
    const eventCutoff = startOfDayKey(pastEnd, REWARD_DAY_TIMEZONE);
    const now = opts.now ?? new Date();
    const pauses = await loadProjectPauses(supabase, project.id, now < eventCutoff ? now : eventCutoff);
    const lookbackKey = streakLookbackKey(todayKey, PROJECT_STREAK_LOOKBACK_DAYS, pauses);
    const earliestDayKey = createdKey > lookbackKey ? createdKey : lookbackKey;

    let query = supabase
        .from( "records" )
        .select( "completed_at" )
        .eq( "project_id", project.id ).eq( "status", "completed" )
        .gte( "completed_at", startOfDayKey( earliestDayKey, REWARD_DAY_TIMEZONE ).toISOString() );

    if( opts.excludeRecordId != null ) query = query.neq( "id", opts.excludeRecordId );

    const { data, error } = await query;
    if( error ) throw new Error( error.message );

    const keys = ( data ?? [] ).filter( r => r.completed_at ).map( r => dateKeyInZone( new Date( r.completed_at ), REWARD_DAY_TIMEZONE ) );

    const status = analyzeStreak( {
        completionDayKeys: [ ...keys, ...( opts.extraDayKeys ?? [] ) ],
        todayKey,
        workDays: project.work_days,
        earliestDayKey,
        maxLookbackDays: PROJECT_STREAK_LOOKBACK_DAYS,
        restores: state.streakRestores,
        pauseIntervals: pauses,
    } );

    return applyStreakDebug( status, state );

}

/** Test panel override of the streak (only while the test panel is enabled). */
export function applyStreakDebug( status: StreakStatus, state: InventoryState ): StreakStatus {

    const debug = state.debug?.streak;
    if( !debug || !isTestPanelEnabled() ) return status;

    const breakKey = debug.lost > 0 ? "0000-00-02" : null;
    const anchorKey = debug.lost > 0 ? "0000-00-01" : null;
    const bonus = anchorKey ? state.streakRestores.filter( r => r.anchorKey === anchorKey ).reduce( ( m, r ) => Math.max( m, r.amount ), 0 ) : 0;

    return { current: debug.current, bonus, effective: debug.current + bonus, breakKey, anchorKey, lost: debug.lost, restored: bonus > 0 };

}

/** Consecutive completed tasks today since the last abandoned one (dashboard / character page). */
export async function loadDailyTaskStreak( supabase: SupabaseClient, projectId: string, now = new Date(), opts: { excludeRecordId?: number } = {} ): Promise<number> {

    const todayStart = startOfDayKey( todayKeyOf( now ), REWARD_DAY_TIMEZONE ).toISOString();

    let query = supabase
        .from( "records" )
        .select( "status, completed_at, updated_at, spontaneous" )
        .eq( "project_id", projectId )
        .or( `completed_at.gte.${todayStart},and(status.eq.abandoned,updated_at.gte.${todayStart})` );

    if( opts.excludeRecordId != null ) query = query.neq( "id", opts.excludeRecordId );

    const { data, error } = await query;
    if( error ) throw new Error( error.message );

    // a 単発タスク rejected at its report doesn't break the streak
    return computeTaskStreak(
        withoutRejectedSpontaneous( data ?? [] )
            .filter( r => r.status === "completed" || r.status === "abandoned" )
            .map( r => ( { status: r.status as "completed" | "abandoned", at: r.completed_at ?? r.updated_at } ) )
    );

}

export interface InventoryChange {
    state: InventoryState;
    events?: InventoryEventDraft[];
    mailbox?: ( MailboxDraft & { record_id?: number | null } )[];
    claim?: { id: number; claim: Record<string, unknown> };
    /** Character XP to add. */
    xp?: number;
    /** New effective project streak (streak restore) for projects.streak. */
    streak?: number;
}

export interface CommitResult<T> {
    value: T;
    state: InventoryState;
    version: number;
    /** XP totals after the change (null when no XP was added). */
    xp: { before: number; after: number; levelAfter: number } | null;
}

/**
 * Runs `change` on the freshly loaded inventory and commits it. `change` must be pure (it can be
 * re-run after a conflict) and may throw InventoryError.
 */
export async function commitInventoryChange<T>(
    supabase: SupabaseClient,
    args: { projectId: string; userId: string },
    change: ( ctx: LoadedInventory & { now: Date } ) => Promise<InventoryChange & { value: T }> | ( InventoryChange & { value: T } ),
): Promise<CommitResult<T>> {

    const requestId = randomUUID();
    const admin = createAdminClient();

    for( let attempt = 1; ; attempt++ ) {

        const now = new Date();
        const loaded = await loadInventory( supabase, args.projectId, args.userId, now );
        const result = await change( { ...loaded, now } );

        const xp = Math.max( 0, Math.round( result.xp ?? 0 ) );
        const character = loaded.project.character;
        const plan = xp > 0 ? characterAward( character, xp ) : null;

        const { data, error } = await admin.rpc( "commit_inventory", {
            p_project_id: args.projectId,
            p_expected_version: loaded.version,
            p_state: result.state,
            p_events: ( result.events ?? [] ).map( e => ( { ...e, xp: e.xp ?? 0 } ) ),
            p_mailbox_add: result.mailbox ?? [],
            p_claim_id: result.claim?.id ?? null,
            p_claim: result.claim?.claim ?? null,
            p_xp: xp,
            p_actor_id: args.userId,
            p_character_id: character.id,
            p_expected_character_version: character.version,
            p_request_id: requestId,
            p_new_streak: result.streak ?? null,
        } );

        if( error ) {
            const conflict = error.message.includes( "inventory_conflict" ) || error.message.includes( "xp_conflict" );
            if( conflict && attempt < MAX_ATTEMPTS ) continue;
            if( conflict ) throw new InventoryError( "conflict" );
            if( error.message.includes( "mailbox_already_claimed" ) ) throw new InventoryError( "already_claimed" );
            throw new Error( error.message );
        }

        return {
            value: result.value,
            state: result.state,
            version: Number( ( data as { version?: number } | null )?.version ) || loaded.version + 1,
            xp: plan,
        };

    }

}
