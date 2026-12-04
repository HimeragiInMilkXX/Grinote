import { describe, expect, it } from "vitest";
import type { StreakStatus } from "@/lib/rewards/streaks";
import { INVENTORY_CONFIG as C } from "./config";
import { ENHANCEMENTS, FOODS } from "./catalog";
import { InventoryError } from "./errors";
import { applyFeed, recipeXp, recommendedRecipe } from "./feeding";
import { activeEffects, applyEnhancement, consumeTaskEffects, enhancementBlock, restoreAmount } from "./effects";
import { buildTaskLoot, computeLootChances, maxPerformanceProduct, resolveGrants, rollTaskLoot, seededRng, type Rng } from "./loot";
import { applyClaim, claimOptions } from "./mailbox";
import { applyStarterPack } from "./starter";
import { applyHourlyDecay, defaultInventoryState, parseInventoryState, type CharacterPreferences, type InventoryState } from "./state";
import { RECIPE_BY_KEY } from "./catalog";

const prefs: CharacterPreferences = { preferred: [ "fresh_fish", "forest_berries" ], disliked: [ "prime_meat", "wild_mushroom" ] };

const withItems = ( items: Record<string, number>, patch: Partial<InventoryState> = {} ): InventoryState => ( { ...defaultInventoryState(), items: { ...items }, ...patch } );

/** RNG returning the given values in order (then 0). */
const fixedRng = ( ...values: number[] ): Rng => { let i = 0; return () => values[i++] ?? 0; };

const noStreak: StreakStatus = { current: 0, bonus: 0, effective: 0, breakKey: null, anchorKey: null, lost: 0, restored: false };

describe( "state", () => {

    it( "parses garbage tolerantly and drops unknown keys", () => {
        const s = parseInventoryState( { items: { fresh_fish: 3, bogus: 5, prime_meat: -1 }, recipes: [ "moonlit_fish", "nope" ], saturation: { meat: { value: 999, progress: 1 } }, timeBonus: "x" } );
        expect( s.items ).toEqual( { fresh_fish: 3 } );
        expect( s.recipes ).toEqual( [ "moonlit_fish" ] );
        expect( s.saturation.meat ).toEqual( { value: C.saturationMax, progress: 1 } );
        expect( s.timeBonus ).toBe( 0 );
        expect( parseInventoryState( null ) ).toEqual( defaultInventoryState() );
    });

    it( "decays saturation per full hour and keeps the remainder", () => {
        const start = new Date( "2026-12-01T00:00:00Z" );
        let s = applyHourlyDecay( defaultInventoryState(), start );
        expect( s.decayAt ).toBe( start.toISOString() );
        s.saturation.meat.value = 45;
        s = applyHourlyDecay( s, new Date( "2026-12-01T02:30:00Z" ) );
        expect( s.saturation.meat.value ).toBe( 25 );
        expect( s.decayAt ).toBe( "2026-12-01T02:00:00.000Z" );
        s = applyHourlyDecay( s, new Date( "2026-12-01T09:00:00Z" ) );
        expect( s.saturation.meat.value ).toBe( 0 );
    });

});

describe( "feeding", () => {

    it( "uses preference multipliers", () => {
        const s = withItems( { fresh_fish: 1, sun_grain: 1, prime_meat: 1 } );
        expect( applyFeed( s, { kind: "food", key: "fresh_fish", quantity: 1 }, prefs ).totalXp ).toBe( 65 );
        expect( applyFeed( s, { kind: "food", key: "sun_grain", quantity: 1 }, prefs ).totalXp ).toBe( 50 );
        expect( applyFeed( s, { kind: "food", key: "prime_meat", quantity: 1 }, prefs ).totalXp ).toBe( 45 );
    });

    it( "stacks saturation every 2 feeds of a category and lowers efficiency", () => {
        const s = withItems( { sun_grain: 6 } );
        const r = applyFeed( s, { kind: "food", key: "sun_grain", quantity: 6 }, prefs );
        // efficiencies: 1, 1, .85, .85, .70, .70
        expect( r.units.map( u => u.xp ) ).toEqual( [ 50, 50, 43, 43, 35, 35 ] );
        expect( r.state.saturation.grain ).toEqual( { value: 45, progress: 0 } );
        expect( r.state.items.sun_grain ).toBeUndefined();
        // other categories untouched
        expect( r.state.saturation.meat.value ).toBe( 0 );
    });

    it( "caps saturation at the max (efficiency floor)", () => {
        const s = withItems( { sun_grain: 30 } );
        const r = applyFeed( s, { kind: "food", key: "sun_grain", quantity: 30 }, prefs );
        expect( r.state.saturation.grain.value ).toBe( C.saturationMax );
        expect( r.units.at( -1 )!.xp ).toBe( Math.round( 50 * ( 100 - C.saturationMax ) / 100 ) );
    });

    it( "fruit foods share one category", () => {
        const s = withItems( { wild_apple: 1, forest_berries: 1 } );
        const a = applyFeed( s, { kind: "food", key: "wild_apple", quantity: 1 }, prefs );
        const b = applyFeed( a.state, { kind: "food", key: "forest_berries", quantity: 1 }, prefs );
        expect( b.state.saturation.fruit.value ).toBe( 15 );
    });

    it( "checks stock and quantity", () => {
        const s = withItems( { fresh_fish: 1 } );
        expect( () => applyFeed( s, { kind: "food", key: "fresh_fish", quantity: 2 }, prefs ) ).toThrow( InventoryError );
        expect( () => applyFeed( s, { kind: "food", key: "fresh_fish", quantity: 0 }, prefs ) ).toThrow( InventoryError );
        expect( () => applyFeed( s, { kind: "food", key: "nope", quantity: 1 }, prefs ) ).toThrow( InventoryError );
    });

    it( "ingredients alone give flat XP and no saturation", () => {
        const s = withItems( { moon_herb: 2 } );
        const r = applyFeed( s, { kind: "ingredient", key: "moon_herb", quantity: 2 }, prefs );
        expect( r.totalXp ).toBe( 2 * C.ingredientXp );
        expect( Object.values( r.state.saturation ).every( x => x.value === 0 && x.progress === 0 ) ).toBe( true );
    });

    it( "recipes need the recipe and both items, and apply the bonus", () => {
        const s = withItems( { fresh_fish: 1, moon_herb: 1 } );
        expect( () => applyFeed( s, { kind: "recipe", key: "moonlit_fish", quantity: 1 }, prefs ) ).toThrow( /レシピ/ );
        const owned = { ...s, recipes: [ "moonlit_fish" ] };
        const r = applyFeed( owned, { kind: "recipe", key: "moonlit_fish", quantity: 1 }, prefs );
        expect( r.totalXp ).toBe( Math.round( ( 65 + 10 ) * 1.25 ) );
        expect( r.state.items ).toEqual( {} );
        expect( r.state.saturation.aquatic.progress ).toBe( 1 );
        expect( recipeXp( RECIPE_BY_KEY.get( "moonlit_fish" )!, prefs ) ).toBe( 94 );
    });

    it( "recipe specials: parfait halves the next gain, stew recovers fungi, apple flexes", () => {
        const parfait = withItems( { forest_berries: 1, silken_milk: 1, sun_grain: 2 }, { recipes: [ "forest_parfait" ] } );
        const p = applyFeed( parfait, { kind: "recipe", key: "forest_parfait", quantity: 1 }, prefs );
        expect( p.state.gainReduction ).toEqual( { factor: 0.5, feeds: 1 } );
        const g = applyFeed( p.state, { kind: "food", key: "sun_grain", quantity: 2 }, prefs );
        expect( g.state.saturation.grain.progress ).toBe( 1.5 );
        expect( g.state.gainReduction ).toBeNull();

        const stewState = withItems( { wild_mushroom: 1, spirit_garlic: 1 }, { recipes: [ "spirit_mushroom_stew" ] } );
        stewState.saturation.fungi = { value: 30, progress: 1 };
        const st = applyFeed( stewState, { kind: "recipe", key: "spirit_mushroom_stew", quantity: 1 }, prefs );
        expect( st.state.saturation.fungi.value ).toBe( 25 ); // 30 + 15 - 20

        const apple = withItems( { wild_apple: 1, golden_honey: 1 }, { recipes: [ "honey_glazed_apple" ] } );
        expect( applyFeed( apple, { kind: "recipe", key: "honey_glazed_apple", quantity: 1 }, prefs ).reaction ).toBe( "flexing" );
    });

    it( "Leaf of Harmony charges are used by disliked feeds only", () => {
        const s = withItems( { prime_meat: 3, sun_grain: 1 }, { effects: { leaf_of_harmony: { remaining: 2, activatedAt: "" } } } );
        const neutral = applyFeed( s, { kind: "food", key: "sun_grain", quantity: 1 }, prefs );
        expect( neutral.state.effects.leaf_of_harmony.remaining ).toBe( 2 );
        const r = applyFeed( s, { kind: "food", key: "prime_meat", quantity: 3 }, prefs );
        expect( r.units.map( u => u.preference ) ).toEqual( [ "neutral", "neutral", "disliked" ] );
        expect( r.units[0].effectUsed ).toBe( "leaf_of_harmony" );
        expect( r.state.effects.leaf_of_harmony ).toBeUndefined();
    });

    it( "recommends the best cookable owned recipe", () => {
        const s = withItems( { fresh_fish: 1, moon_herb: 1 }, { recipes: [ "moonlit_fish" ] } );
        expect( recommendedRecipe( s, "fresh_fish", prefs )?.key ).toBe( "moonlit_fish" );
        expect( recommendedRecipe( { ...s, items: { fresh_fish: 1 } }, "fresh_fish", prefs ) ).toBeNull();
    });

});

describe( "loot chances", () => {

    it( "food chance is performance over its maximum, base and character excluded", () => {
        const max = { timeFactor: 1.6, projectStreakFactor: 1.1, taskStreakFactor: 1.05, aiFactor: 1.15 };
        expect( maxPerformanceProduct() ).toBeCloseTo( 1.6 * 1.1 * 1.05 * 1.15 );
        expect( computeLootChances( max, null ).food ).toBeCloseTo( 1 );
        const typical = computeLootChances( { timeFactor: 1.4, projectStreakFactor: 1, taskStreakFactor: 1, aiFactor: 1.105 }, { attempt: 30, seriousness: 26 } );
        expect( typical.food ).toBeCloseTo( 1.4 * 1.105 / maxPerformanceProduct() );
        expect( typical.ingredient ).toBeCloseTo( 56 / 70 );
        expect( typical.ingredientBasis ).toBe( "ai" );
    });

    it( "no AI analysis uses the default ingredient chance", () => {
        const c = computeLootChances( { timeFactor: 1, projectStreakFactor: 1, taskStreakFactor: 1, aiFactor: 1 }, null );
        expect( c.ingredient ).toBe( C.noAiIngredientChance );
        expect( c.ingredientBasis ).toBe( "no_ai" );
    });

});

describe( "loot rolls", () => {

    const chances = { food: 0.8, ingredient: 0.8, ingredientBasis: "ai" as const };
    const base = { state: defaultInventoryState(), prefs, chances, streakBefore: 0, streakAfter: 1, dailyStreak: 1 };

    it( "gives 2 foods and 2 ingredients by default", () => {
        const grants = rollTaskLoot( { ...base, rng: seededRng( 1 ) } );
        expect( grants.filter( g => g.kind === "food" ) ).toHaveLength( C.lootFoodCount );
        expect( grants.filter( g => g.kind === "ingredient" ) ).toHaveLength( C.lootIngredientCount );
    });

    it( "a hit gives a preferred food, a miss a non-preferred one", () => {
        // roll, pick, roll, pick, then ingredients
        const grants = rollTaskLoot( { ...base, rng: fixedRng( 0.1, 0, 0.9, 0 ) } );
        const foods = grants.filter( g => g.kind === "food" );
        expect( prefs.preferred ).toContain( foods[0].key );
        expect( foods[0].roll ).toEqual( { chance: 0.8, hit: true } );
        expect( prefs.preferred ).not.toContain( foods[1].key );
    });

    it( "an ingredient hit fits an owned recipe", () => {
        const state = withItems( {}, { recipes: [ "starlight_omelet" ] } );
        for( let seed = 0; seed < 20; seed++ ) {
            const grants = rollTaskLoot( { ...base, state, chances: { ...chances, ingredient: 1 }, rng: seededRng( seed ) } );
            for( const g of grants.filter( g => g.kind === "ingredient" ) ) expect( g.key ).toBe( "star_blossom" );
        }
    });

    it( "without recipes, an ingredient hit pairs with a held food", () => {
        const state = withItems( { golden_carrot: 1 } );
        const grants = rollTaskLoot( { ...base, state, prefs: { preferred: [ "golden_carrot" ], disliked: [] }, chances: { food: 1, ingredient: 1, ingredientBasis: "ai" }, rng: seededRng( 3 ) } );
        for( const g of grants.filter( g => g.kind === "ingredient" ) ) expect( g.key ).toBe( "sun_oil" );
    });

    it( "project streak milestones: every 5 a discovery, every 10 also an enhancement", () => {
        const at5 = rollTaskLoot( { ...base, streakBefore: 4, streakAfter: 5, rng: seededRng( 2 ) } );
        expect( at5.filter( g => g.kind === "discovery" ) ).toHaveLength( 1 );
        expect( at5.filter( g => g.kind === "enhancement" ) ).toHaveLength( 0 );
        const at10 = rollTaskLoot( { ...base, streakBefore: 9, streakAfter: 10, rng: seededRng( 2 ) } );
        expect( at10.filter( g => g.kind === "discovery" ) ).toHaveLength( 1 );
        expect( at10.filter( g => g.kind === "enhancement" ) ).toHaveLength( 1 );
        const same = rollTaskLoot( { ...base, streakBefore: 5, streakAfter: 5, rng: seededRng( 2 ) } );
        expect( same.filter( g => g.kind === "discovery" ) ).toHaveLength( 0 );
    });

    it( "streak discovery prefers undiscovered ones, streak enhancement prefers discovered ones", () => {
        const allButOne = ENHANCEMENTS.map( e => e.discovery ).filter( d => d !== "art_of_resonance" );
        const grants = rollTaskLoot( { ...base, state: withItems( {}, { discoveries: allButOne } ), streakBefore: 4, streakAfter: 5, rng: seededRng( 9 ) } );
        expect( grants.find( g => g.kind === "discovery" )!.key ).toBe( "art_of_resonance" );

        for( let seed = 0; seed < 30; seed++ ) {
            const grants = rollTaskLoot( { ...base, state: withItems( {}, { discoveries: [ "principle_of_momentum", "principle_of_ascension" ] } ), streakBefore: 9, streakAfter: 10, rng: seededRng( seed ) } );
            const known = new Set( [ "principle_of_momentum", "principle_of_ascension", ...grants.filter( g => g.kind === "discovery" ).map( g => g.key ) ] );
            const e = grants.find( g => g.kind === "enhancement" )!;
            expect( known.has( ENHANCEMENTS.find( x => x.key === e.key )!.discovery ), e.key ).toBe( true );
        }
    });

    it( "daily task streak: every 2 a recipe, every 4 a recipe + ingredient", () => {
        const count = ( daily: number, kind: string ) => rollTaskLoot( { ...base, dailyStreak: daily, rng: seededRng( 5 ) } ).filter( g => g.source.startsWith( "daily" ) && g.kind === kind ).length;
        expect( count( 1, "recipe" ) ).toBe( 0 );
        expect( count( 2, "recipe" ) ).toBe( 1 );
        expect( count( 2, "ingredient" ) ).toBe( 0 );
        expect( count( 4, "recipe" ) ).toBe( 1 );
        expect( count( 4, "ingredient" ) ).toBe( 1 );
        expect( count( 6, "recipe" ) ).toBe( 1 );
    });

});

describe( "special-case rules", () => {

    it( "duplicate recipe becomes the recipe's XP", () => {
        const state = withItems( {}, { recipes: [ "moonlit_fish" ] } );
        const r = resolveGrants( state, [ { kind: "recipe", key: "moonlit_fish", source: "daily_recipe" } ], prefs );
        expect( r.grants[0].outcome ).toBe( "converted_xp" );
        expect( r.bonusXp ).toBe( 94 );
        expect( r.state.recipes ).toEqual( [ "moonlit_fish" ] );
    });

    it( "duplicate discovery becomes its enhancement", () => {
        const state = withItems( {}, { discoveries: [ "essence_of_renewal" ] } );
        const r = resolveGrants( state, [ { kind: "discovery", key: "essence_of_renewal", source: "streak_discovery" } ], prefs );
        expect( r.grants.map( g => g.outcome ) ).toEqual( [ "converted_enhancement", "added" ] );
        expect( r.state.items.dew_of_renewal ).toBe( 1 );
    });

    it( "undiscovered enhancements are stored but locked", () => {
        const r = resolveGrants( defaultInventoryState(), [ { kind: "enhancement", key: "shard_of_ascension", source: "streak_enhancement" } ], prefs );
        expect( r.grants[0].outcome ).toBe( "added_locked" );
        expect( r.state.items.shard_of_ascension ).toBe( 1 );
    });

    it( "overflowing enhancements become food picks in the mailbox (standard 1, rare 2)", () => {
        const state = withItems( { dew_of_renewal: 5, gem_of_affection: 5 } );
        const r = resolveGrants( state, [
            { kind: "enhancement", key: "dew_of_renewal", source: "streak_enhancement" },
            { kind: "enhancement", key: "gem_of_affection", source: "streak_enhancement" },
        ], prefs );
        expect( r.grants.map( g => g.outcome ) ).toEqual( [ "overflow", "overflow" ] );
        expect( r.mailbox.map( m => m.payload.count ) ).toEqual( [ 1, 2 ] );
        expect( r.state.items.dew_of_renewal ).toBe( 5 );
    });

});

describe( "buildTaskLoot", () => {

    const factors = { timeFactor: 1.6, projectStreakFactor: 1, taskStreakFactor: 1, aiFactor: 1 };

    it( "accumulates the time bonus and turns each 5 into a choice", () => {
        const state = withItems( {}, { timeBonus: 4.7 } );
        const { state: next, loot } = buildTaskLoot( { state, prefs, factors, rubric: null, streakBefore: 0, streakAfter: 1, dailyStreak: 1, rng: seededRng( 1 ) } );
        expect( loot.timeBonus.choices ).toBe( 1 );
        expect( next.timeBonus ).toBeCloseTo( 0.3 );
        expect( loot.mailbox.filter( m => m.kind === "pick_recipe_or_discovery" ) ).toHaveLength( 1 );
    });

    it( "decays saturation once per task", () => {
        const state = defaultInventoryState();
        state.saturation.meat.value = 30;
        const { state: next } = buildTaskLoot( { state, prefs, factors, rubric: null, streakBefore: 0, streakAfter: 1, dailyStreak: 1, rng: seededRng( 1 ) } );
        expect( next.saturation.meat.value ).toBe( 30 - C.saturationDecayPerTask );
    });

});

describe( "enhancements", () => {

    const ctx = { streak: noStreak, now: new Date( "2026-12-03T00:00:00Z" ), todayKey: "2026-12-03" };

    it( "can't be used without the discovery", () => {
        const s = withItems( { crystal_of_momentum: 1 } );
        expect( enhancementBlock( s, "crystal_of_momentum", null ) ).toBe( "undiscovered" );
        expect( () => applyEnhancement( s, "crystal_of_momentum", ctx ) ).toThrow( InventoryError );
    });

    it( "task XP boosts don't stack with themselves but coexist", () => {
        const s = withItems( { crystal_of_momentum: 2, shard_of_ascension: 1 }, { discoveries: [ "principle_of_momentum", "principle_of_ascension" ] } );
        const a = applyEnhancement( s, "crystal_of_momentum", ctx ).state;
        expect( enhancementBlock( a, "crystal_of_momentum", null ) ).toBe( "effect_active" );
        const b = applyEnhancement( a, "shard_of_ascension", ctx ).state;
        expect( activeEffects( b ).map( e => e.key ) ).toEqual( [ "crystal_of_momentum", "shard_of_ascension" ] );

        const t1 = consumeTaskEffects( b );
        expect( t1.factor ).toBeCloseTo( 1.35 );
        const t2 = consumeTaskEffects( t1.state );
        expect( t2.factor ).toBeCloseTo( 1.10 );
        const t3 = consumeTaskEffects( consumeTaskEffects( t2.state ).state );
        expect( t3.factor ).toBe( 1 );
    });

    it( "saturation resets need something to reset and a category for Dew", () => {
        const s = withItems( { dew_of_renewal: 1, elixir_of_renewal: 1 }, { discoveries: [ "essence_of_renewal", "art_of_rejuvenation" ] } );
        expect( enhancementBlock( s, "dew_of_renewal", null ) ).toBe( "nothing_to_reset" );
        s.saturation.meat.value = 45;
        s.saturation.egg.value = 15;
        expect( () => applyEnhancement( s, "dew_of_renewal", ctx ) ).toThrow( /カテゴリ/ );
        const one = applyEnhancement( s, "dew_of_renewal", ctx, { category: "meat" } ).state;
        expect( one.saturation.meat.value ).toBe( 0 );
        expect( one.saturation.egg.value ).toBe( 15 );
        const all = applyEnhancement( s, "elixir_of_renewal", ctx ).state;
        expect( Object.values( all.saturation ).every( x => x.value === 0 ) ).toBe( true );
    });

    it( "streak restores need a lost streak of 2+ and work once per break", () => {
        const s = withItems( { fragment_of_time: 2, hourglass_of_eternity: 1 }, { discoveries: [ "echoes_of_the_past", "secrets_of_continuity" ] } );
        expect( enhancementBlock( s, "fragment_of_time", noStreak ) ).toBe( "no_streak_loss" );
        const short: StreakStatus = { ...noStreak, anchorKey: "2026-12-01", breakKey: "2026-12-02", lost: 1 };
        expect( enhancementBlock( s, "fragment_of_time", short ) ).toBe( "no_streak_loss" );
        const loss: StreakStatus = { ...short, lost: 7 };
        expect( restoreAmount( ENHANCEMENTS.find( e => e.key === "fragment_of_time" )!, loss ) ).toBe( 4 );
        const r = applyEnhancement( s, "fragment_of_time", { ...ctx, streak: loss } );
        expect( r.state.streakRestores ).toEqual( [ expect.objectContaining( { anchorKey: "2026-12-01", amount: 4, usedOnKey: "2026-12-03" } ) ] );
        expect( enhancementBlock( r.state, "hourglass_of_eternity", { ...loss, restored: true, bonus: 4 } ) ).toBe( "streak_already_restored" );
    });

});

describe( "mailbox", () => {

    it( "food picks need exactly the right number of valid foods", () => {
        const item = { kind: "pick_food" as const, payload: { count: 2, reason: "enhancement_overflow" as const } };
        const s = defaultInventoryState();
        expect( () => applyClaim( s, item, { type: "foods", keys: [ "fresh_fish" ] } ) ).toThrow( InventoryError );
        expect( () => applyClaim( s, item, { type: "foods", keys: [ "fresh_fish", "nope" ] } ) ).toThrow( InventoryError );
        expect( applyClaim( s, item, { type: "foods", keys: [ "fresh_fish", "fresh_fish" ] } ).state.items ).toEqual( { fresh_fish: 2 } );
    });

    it( "recipe/discovery choices only offer what isn't owned; exhausted becomes food picks", () => {
        const item = { kind: "pick_recipe_or_discovery" as const, payload: { count: 1, reason: "time_bonus" as const } };
        const s = withItems( {}, { recipes: [ "moonlit_fish" ] } );
        const o = claimOptions( item, s );
        expect( o.mode === "recipe_or_discovery" && o.recipes.includes( "moonlit_fish" ) ).toBe( false );
        expect( () => applyClaim( s, item, { type: "recipe", key: "moonlit_fish" } ) ).toThrow( InventoryError );
        expect( applyClaim( s, item, { type: "discovery", key: "art_of_resonance" } ).state.discoveries ).toEqual( [ "art_of_resonance" ] );

        const full = withItems( {}, { recipes: [ ...RECIPE_BY_KEY.keys() ], discoveries: ENHANCEMENTS.map( e => e.discovery ) } );
        expect( claimOptions( item, full ) ).toEqual( { mode: "foods", count: C.exhaustedChoiceFoodPicks } );
    });

});

describe( "starter pack", () => {

    it( "gives a preferred food first, only once", () => {
        const r = applyStarterPack( defaultInventoryState(), prefs, seededRng( 4 ) )!;
        expect( prefs.preferred ).toContain( r.granted[0].key );
        const total = r.granted.reduce( ( s, g ) => s + g.qty, 0 );
        expect( total ).toBe( C.starterPack.foods + C.starterPack.ingredients );
        expect( applyStarterPack( r.state, prefs, seededRng( 4 ) ) ).toBeNull();
        expect( FOODS.length ).toBe( 8 );
    });

});
