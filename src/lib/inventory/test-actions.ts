"use server";

/**
 * Server actions of the /test inventory simulation panel. Every action refuses to run unless the
 * test panel is enabled (development, or ENABLE_TEST_PANEL=1). Changes are real (same RPC as the
 * app) and are written to the history as `test` events.
 */

import { createActionClient } from "@/utils/supabase/actions";
import { createClient, requireUser } from "@/utils/supabase/server";
import { buildLevelCurve, getGrowthStage, getLevelState } from "@/lib/character/level";
import { calculateTaskReward, type RewardFactors } from "@/lib/rewards/engine";
import { ENHANCEMENT_BY_KEY, FOOD_CATEGORY_KEYS, stockKindOf, RECIPE_BY_KEY, DISCOVERY_BY_KEY, type FoodCategory } from "./catalog";
import { INVENTORY_CONFIG } from "./config";
import { consumeTaskEffects } from "./effects";
import { describeInventoryError, InventoryError } from "./errors";
import { buildTaskLoot, seededRng, type MailboxDraft, type TaskLoot } from "./loot";
import { loadInventoryView, type InventoryView } from "./data";
import { commitInventoryChange, loadInventory, type InventoryChange } from "./server";
import { defaultInventoryState, type InventoryState } from "./state";
import { isTestPanelEnabled } from "./test-panel";

function guard() {

    if( !isTestPanelEnabled() ) throw new Error( "The test panel is disabled" );

}

type Result<T = object> = ( { ok: true; view: InventoryView } & T ) | { ok: false; message: string };

async function run<T extends object>( projectId: string, fn: ( userId: string ) => Promise<T> ): Promise<Result<T>> {

    try {
        guard();
        const supabase = await createActionClient();
        const user = await requireUser( supabase );
        const value = await fn( user.id );
        const view = await loadInventoryView( await createClient(), projectId, user.id );
        return { ok: true, view, ...value };
    }
    catch( e ) {
        console.error( "[test panel]", e );
        return { ok: false, message: e instanceof InventoryError || !( e instanceof Error ) ? describeInventoryError( e ) : e.message };
    }

}

async function commit( projectId: string, userId: string, change: ( state: InventoryState, now: Date ) => Omit<InventoryChange, "state"> & { state: InventoryState } ) {

    const supabase = await createActionClient();
    return commitInventoryChange( supabase, { projectId, userId }, ( { state, now } ) => ( { ...change( state, now ), value: null } ) );

}

export interface TestProject { id: string; name: string; character: string | null; level: number; xp: number }

export async function listTestProjects(): Promise<TestProject[]> {

    guard();
    const supabase = await createClient();
    const user = await requireUser( supabase );
    const { data, error } = await supabase
        .from( "projects" )
        .select( "id, name, character_xp, character_level, characters ( name )" )
        .eq( "user_id", user.id )
        .order( "created_at", { ascending: false } );
    if( error ) throw new Error( error.message );

    return ( data ?? [] ).map( p => ( {
        id: p.id, name: p.name,
        character: ( p.characters as unknown as { name: string } | null )?.name ?? null,
        level: Number( p.character_level ) || 1,
        xp: Number( p.character_xp ) || 0,
    } ) );

}

export async function getTestView( projectId: string ): Promise<Result> {

    return run( projectId, async () => ( {} ) );

}

export interface TestInventoryPatch {
    items?: Record<string, number>;
    recipes?: string[];
    discoveries?: string[];
    /** enhancement key -> remaining (0 removes the effect) */
    effects?: Record<string, number>;
    saturation?: Partial<Record<FoodCategory, number>>;
    timeBonus?: number;
    /** null clears the override */
    debugStreak?: { current: number; lost: number } | null;
}

/** Overwrites parts of the inventory. */
export async function setTestInventory( projectId: string, patch: TestInventoryPatch ): Promise<Result> {

    return run( projectId, async userId => {
        await commit( projectId, userId, ( state, now ) => {

            if( patch.items ) {
                for( const [ key, qty ] of Object.entries( patch.items ) ) {
                    if( !stockKindOf( key ) ) continue;
                    const n = Math.max( 0, Math.floor( Number( qty ) || 0 ) );
                    if( n > 0 ) state.items[key] = n; else delete state.items[key];
                }
            }
            if( patch.recipes ) state.recipes = patch.recipes.filter( k => RECIPE_BY_KEY.has( k ) );
            if( patch.discoveries ) state.discoveries = patch.discoveries.filter( k => DISCOVERY_BY_KEY.has( k ) );
            if( patch.effects ) {
                for( const [ key, remaining ] of Object.entries( patch.effects ) ) {
                    if( !ENHANCEMENT_BY_KEY.has( key ) ) continue;
                    const n = Math.max( 0, Math.floor( Number( remaining ) || 0 ) );
                    if( n > 0 ) state.effects[key] = { remaining: n, activatedAt: state.effects[key]?.activatedAt ?? now.toISOString() };
                    else delete state.effects[key];
                }
            }
            if( patch.saturation ) {
                for( const cat of FOOD_CATEGORY_KEYS ) {
                    const v = patch.saturation[cat];
                    if( v === undefined ) continue;
                    state.saturation[cat] = { value: Math.min( INVENTORY_CONFIG.saturationMax, Math.max( 0, Math.round( Number( v ) || 0 ) ) ), progress: 0 };
                }
            }
            if( patch.timeBonus !== undefined ) state.timeBonus = Math.max( 0, Number( patch.timeBonus ) || 0 );
            if( patch.debugStreak !== undefined ) {
                state.debug = { ...state.debug, streak: patch.debugStreak ? { current: Math.max( 0, Math.floor( patch.debugStreak.current ) ), lost: Math.max( 0, Math.floor( patch.debugStreak.lost ) ) } : undefined };
                // a new simulated break: forget restores of the previous simulated one
                state.streakRestores = state.streakRestores.filter( r => !r.anchorKey.startsWith( "0000" ) );
            }

            return { state, events: [ { kind: "test", payload: { note: "インベントリ編集", patch } } ] };
        } );
        return {};
    } );

}

/** Moves the hourly saturation decay forward by `hours` (as if that time had passed). */
export async function advanceTestClock( projectId: string, hours: number ): Promise<Result> {

    return run( projectId, async userId => {
        const h = Math.max( 1, Math.min( 24 * 14, Math.floor( Number( hours ) || 1 ) ) );
        await commit( projectId, userId, ( state, now ) => {
            const from = state.decayAt ? Date.parse( state.decayAt ) : now.getTime();
            state.decayAt = new Date( ( Number.isFinite( from ) ? from : now.getTime() ) - h * 3_600_000 ).toISOString();
            return { state, events: [ { kind: "test", payload: { note: `時計を${h}時間進めた` } } ] };
        } );
        return {};
    } );

}

export async function addTestMailbox( projectId: string, kind: MailboxDraft[ "kind" ], count: number ): Promise<Result> {

    return run( projectId, async userId => {
        const n = Math.max( 1, Math.min( 5, Math.floor( Number( count ) || 1 ) ) );
        await commit( projectId, userId, state => ( {
            state,
            mailbox: [ { kind, payload: { count: kind === "pick_food" ? n : 1, reason: "test" } } ],
            events: [ { kind: "test", payload: { note: "郵便箱に追加" } } ],
        } ) );
        return {};
    } );

}

/** Empty inventory (no starter pack), and unclaimed mailbox items removed. History and XP stay. */
export async function resetTestInventory( projectId: string ): Promise<Result> {

    return run( projectId, async userId => {
        const supabase = await createActionClient();
        const { error } = await supabase.from( "reward_mailbox" ).delete().eq( "project_id", projectId ).is( "claimed_at", null );
        if( error ) throw new Error( error.message );
        await commit( projectId, userId, () => ( { state: { ...defaultInventoryState(), starterGiven: true }, events: [ { kind: "test", payload: { note: "インベントリをリセット" } } ] } ) );
        return {};
    } );

}

export interface TestTaskInput {
    estimatedMinutes: number;
    actualMinutes: number;
    /** Effective project streak before / after this task. */
    streakBefore: number;
    streakAfter: number;
    /** Today's task streak including this task. */
    dailyStreak: number;
    /** null = no AI analysis */
    ai: { score: number; attempt: number; seriousness: number } | null;
    seed: number;
}

export interface TestTaskResult {
    factors: RewardFactors;
    awardedXp: number;
    totalXp: number;
    loot: TaskLoot;
    applied: boolean;
}

/**
 * Simulates a task completion: the same reward + loot code as a real report confirmation, with a
 * seeded RNG so the preview and the apply give the same result. `apply` commits it (test event,
 * real XP and mailbox) without creating a record.
 */
export async function simulateTestTask( projectId: string, input: TestTaskInput, apply: boolean ): Promise<Result<{ result: TestTaskResult }>> {

    return run( projectId, async userId => {

        const supabase = await createActionClient();
        let out: TestTaskResult | null = null;

        const compute = ( state: InventoryState, project: { character_xp: number; growth_step: Parameters<typeof buildLevelCurve>[0]; prefs: Parameters<typeof buildTaskLoot>[0][ "prefs" ] } ) => {

            const level = getLevelState( project.character_xp, buildLevelCurve( project.growth_step ) ).level;
            const stage = getGrowthStage( level, project.growth_step );
            const effects = consumeTaskEffects( state );
            const result = calculateTaskReward( {
                estimatedTime: Math.max( 0, input.estimatedMinutes ),
                actualTime: Math.max( 0, input.actualMinutes ),
                projectStreak: Math.max( 0, input.streakAfter ),
                taskStreak: Math.max( 0, input.dailyStreak - 1 ),
                aiScore: input.ai ? input.ai.score : null,
                growthStage: stage.stage,
                maxStage: stage.maxStage,
                effectBonus: effects.factor - 1,
            } );
            const built = buildTaskLoot( {
                state: effects.state,
                prefs: project.prefs,
                factors: result.factors,
                rubric: input.ai ? { attempt: input.ai.attempt, seriousness: input.ai.seriousness } : null,
                streakBefore: Math.max( 0, input.streakBefore ),
                streakAfter: Math.max( 0, input.streakAfter ),
                dailyStreak: Math.max( 1, input.dailyStreak ),
                effects: effects.used,
                rng: seededRng( Math.floor( input.seed ) || 1 ),
            } );
            return { result, ...built };

        };

        if( !apply ) {
            const { state, project } = await loadInventory( supabase, projectId, userId );
            const c = compute( state, project );
            out = { factors: c.result.factors, awardedXp: c.result.awardedXp, totalXp: c.result.awardedXp + c.loot.bonusXp, loot: c.loot, applied: false };
            return { result: out };
        }

        await commitInventoryChange( supabase, { projectId, userId }, ( { state, project } ) => {
            const c = compute( state, project );
            out = { factors: c.result.factors, awardedXp: c.result.awardedXp, totalXp: c.result.awardedXp + c.loot.bonusXp, loot: c.loot, applied: true };
            return {
                value: null,
                state: c.state,
                xp: out.totalXp,
                mailbox: c.loot.mailbox,
                events: [ { kind: "test", payload: { note: "タスク完了シミュレーション", grants: c.loot.grants, input }, xp: out.totalXp } ],
            };
        } );

        return { result: out! };

    } );

}
