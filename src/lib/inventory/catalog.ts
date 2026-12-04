/**
 * Item catalog of the inventory system. Adding an item = adding an entry here (+ its icon, see
 * docs/inventory-system.md "Adding items"). Keys are stored in the DB (inventory state, loot
 * snapshots, history), so never rename or reuse a key once it shipped; add a new one instead.
 *
 * Client-safe (no server imports): the character page, tooltips and the test panel read it.
 */

// ---- basic food categories -------------------------------------------------------------------

export const FOOD_CATEGORIES = {
    aquatic: { name: "魚介", icon: "🐟" },
    meat: { name: "肉", icon: "🍖" },
    fruit: { name: "果物", icon: "🍎" },
    fungi: { name: "きのこ", icon: "🍄" },
    vegetable: { name: "野菜", icon: "🥕" },
    grain: { name: "穀物", icon: "🌾" },
    egg: { name: "卵", icon: "🥚" },
} as const;

export type FoodCategory = keyof typeof FOOD_CATEGORIES;

export const FOOD_CATEGORY_KEYS = Object.keys( FOOD_CATEGORIES ) as FoodCategory[];

// ---- items -------------------------------------------------------------------------------------

interface ItemBase {
    key: string;
    /** Display name (UI is Japanese). */
    name: string;
    /** English name (docs, art prompts). */
    nameEn: string;
    description: string;
}

export interface FoodDef extends ItemBase { category: FoodCategory }

export interface IngredientDef extends ItemBase {}

export type RecipeSpecial =
    /** The character plays its special happy reaction. */
    | { kind: "happy_reaction" }
    /** The next `feeds` feeds (food or recipe) add only `factor` × the usual saturation progress. */
    | { kind: "saturation_gain_reduction"; feeds: number; factor: number }
    /** Removes `amount` saturation from `category` after eating. */
    | { kind: "recover_saturation"; category: FoodCategory; amount: number };

export interface RecipeDef extends ItemBase {
    food: string;
    ingredient: string;
    /** XP bonus on (food XP with preference + ingredient XP): 0.25 = +25%. */
    bonus: number;
    special?: RecipeSpecial;
}

export type EnhancementRarity = "standard" | "rare";

export type EnhancementEffect =
    /** Resets the saturation of one category the user picks. */
    | { kind: "reset_saturation_one" }
    /** Resets the saturation of every category. */
    | { kind: "reset_saturation_all" }
    /** The next `tasks` completed tasks get +`bonus` task XP. Not stackable with itself. */
    | { kind: "task_xp_boost"; bonus: number; tasks: number }
    /** Restores `ratio` of the streak lost at the last break (once per break). */
    | { kind: "streak_restore"; ratio: number }
    /** The next `feeds` feeds of `from` food count as `to`. Not stackable with itself. */
    | { kind: "preference_shift"; from: "disliked" | "neutral"; to: "neutral" | "preferred"; feeds: number };

export interface EnhancementDef extends ItemBase {
    rarity: EnhancementRarity;
    /** Discovery key that unlocks using this enhancement. */
    discovery: string;
    effect: EnhancementEffect;
    /** Max quantity held at once; more overflows into a food pick (mailbox). */
    maxHold: number;
}

export interface DiscoveryDef extends ItemBase {
    /** Enhancement this discovery unlocks (a duplicate discovery turns into one of these). */
    enhancement: string;
}

export const FOODS: readonly FoodDef[] = [
    { key: "fresh_fish", name: "新鮮な魚", nameEn: "Fresh Fish", category: "aquatic", description: "川で獲れたばかりのぴちぴちの魚。" },
    { key: "prime_meat", name: "極上肉", nameEn: "Prime Meat", category: "meat", description: "霜降りが美しい厚切りの肉。" },
    { key: "wild_apple", name: "野生のりんご", nameEn: "Wild Apple", category: "fruit", description: "森の奥で実った甘酸っぱいりんご。" },
    { key: "forest_berries", name: "森のベリー", nameEn: "Forest Berries", category: "fruit", description: "色とりどりの小さな森の実。" },
    { key: "wild_mushroom", name: "野生のきのこ", nameEn: "Wild Mushroom", category: "fungi", description: "香りの良い大きなきのこ。" },
    { key: "golden_carrot", name: "黄金のにんじん", nameEn: "Golden Carrot", category: "vegetable", description: "金色に輝く栄養たっぷりのにんじん。" },
    { key: "sun_grain", name: "太陽の穀物", nameEn: "Sun Grain", category: "grain", description: "陽の光をたっぷり浴びた穂。" },
    { key: "mystic_egg", name: "神秘の卵", nameEn: "Mystic Egg", category: "egg", description: "ほのかに光る不思議な卵。" },
];

export const INGREDIENTS: readonly IngredientDef[] = [
    { key: "moon_herb", name: "月のハーブ", nameEn: "Moon Herb", description: "月明かりの下で摘んだ香草。" },
    { key: "crystal_salt", name: "水晶の塩", nameEn: "Crystal Salt", description: "きらきら光る結晶の塩。" },
    { key: "golden_honey", name: "黄金のはちみつ", nameEn: "Golden Honey", description: "とろりと甘い黄金色のはちみつ。" },
    { key: "silken_milk", name: "絹のミルク", nameEn: "Silken Milk", description: "絹のようになめらかなミルク。" },
    { key: "spirit_garlic", name: "精霊のにんにく", nameEn: "Spirit Garlic", description: "元気が湧いてくる不思議なにんにく。" },
    { key: "sun_oil", name: "太陽のオイル", nameEn: "Sun Oil", description: "太陽の香りがする黄金のオイル。" },
    { key: "golden_butter", name: "黄金のバター", nameEn: "Golden Butter", description: "濃厚でコクのあるバター。" },
    { key: "star_blossom", name: "星の花", nameEn: "Star Blossom", description: "星のかたちをした食べられる花。" },
];

export const RECIPES: readonly RecipeDef[] = [
    { key: "moonlit_fish", name: "月夜の焼き魚", nameEn: "Moonlit Fish", food: "fresh_fish", ingredient: "moon_herb", bonus: 0.25, description: "月のハーブで香りづけした焼き魚。" },
    { key: "crystal_steak", name: "クリスタルステーキ", nameEn: "Crystal Steak", food: "prime_meat", ingredient: "crystal_salt", bonus: 0.30, description: "水晶の塩でシンプルに焼き上げたステーキ。" },
    { key: "honey_glazed_apple", name: "はちみつりんご", nameEn: "Honey Glazed Apple", food: "wild_apple", ingredient: "golden_honey", bonus: 0.20, special: { kind: "happy_reaction" }, description: "黄金のはちみつをからめた焼きりんご。食べると特別に喜ぶ。" },
    { key: "forest_parfait", name: "森のパフェ", nameEn: "Forest Parfait", food: "forest_berries", ingredient: "silken_milk", bonus: 0.20, special: { kind: "saturation_gain_reduction", feeds: 1, factor: 0.5 }, description: "ベリーとミルクの軽いパフェ。次の食事の満腹度の上がり方が半分になる。" },
    { key: "spirit_mushroom_stew", name: "精霊きのこシチュー", nameEn: "Spirit Mushroom Stew", food: "wild_mushroom", ingredient: "spirit_garlic", bonus: 0.15, special: { kind: "recover_saturation", category: "fungi", amount: 20 }, description: "体が温まるシチュー。きのこの満腹度が20下がる。" },
    { key: "sun_roasted_carrot", name: "太陽のローストキャロット", nameEn: "Sun Roasted Carrot", food: "golden_carrot", ingredient: "sun_oil", bonus: 0.25, description: "太陽のオイルでじっくり焼いたにんじん。" },
    { key: "golden_harvest_bread", name: "黄金の収穫パン", nameEn: "Golden Harvest Bread", food: "sun_grain", ingredient: "golden_butter", bonus: 0.20, special: { kind: "saturation_gain_reduction", feeds: 2, factor: 0.5 }, description: "バターたっぷりのふわふわパン。次の2回の食事の満腹度の上がり方が半分になる。" },
    { key: "starlight_omelet", name: "星明かりのオムレツ", nameEn: "Starlight Omelet", food: "mystic_egg", ingredient: "star_blossom", bonus: 0.35, description: "星の花を添えたきらめくオムレツ。" },
];

export const ENHANCEMENTS: readonly EnhancementDef[] = [
    { key: "dew_of_renewal", name: "再生のしずく", nameEn: "Dew of Renewal", rarity: "standard", discovery: "essence_of_renewal", maxHold: 5, effect: { kind: "reset_saturation_one" }, description: "選んだカテゴリの満腹度を0に戻す。" },
    { key: "elixir_of_renewal", name: "再生のエリクサー", nameEn: "Elixir of Renewal", rarity: "rare", discovery: "art_of_rejuvenation", maxHold: 5, effect: { kind: "reset_saturation_all" }, description: "すべてのカテゴリの満腹度を0に戻す。" },
    { key: "crystal_of_momentum", name: "勢いの結晶", nameEn: "Crystal of Momentum", rarity: "standard", discovery: "principle_of_momentum", maxHold: 5, effect: { kind: "task_xp_boost", bonus: 0.10, tasks: 3 }, description: "次の3タスクの獲得XPが+10%（重ねがけ不可）。" },
    { key: "shard_of_ascension", name: "飛躍のかけら", nameEn: "Shard of Ascension", rarity: "rare", discovery: "principle_of_ascension", maxHold: 5, effect: { kind: "task_xp_boost", bonus: 0.25, tasks: 1 }, description: "次の1タスクの獲得XPが+25%（重ねがけ不可）。" },
    { key: "fragment_of_time", name: "時のかけら", nameEn: "Fragment of Time", rarity: "standard", discovery: "echoes_of_the_past", maxHold: 2, effect: { kind: "streak_restore", ratio: 0.5 }, description: "途切れた連続日数の50%を取り戻す。" },
    { key: "hourglass_of_eternity", name: "永遠の砂時計", nameEn: "Hourglass of Eternity", rarity: "rare", discovery: "secrets_of_continuity", maxHold: 2, effect: { kind: "streak_restore", ratio: 1 }, description: "途切れた連続日数を100%取り戻す。" },
    { key: "leaf_of_harmony", name: "調和の葉", nameEn: "Leaf of Harmony", rarity: "standard", discovery: "art_of_adaptation", maxHold: 5, effect: { kind: "preference_shift", from: "disliked", to: "neutral", feeds: 2 }, description: "次の2回、苦手な食べ物を普通の食べ物として食べられる。" },
    { key: "gem_of_affection", name: "愛情の宝石", nameEn: "Gem of Affection", rarity: "rare", discovery: "art_of_resonance", maxHold: 5, effect: { kind: "preference_shift", from: "neutral", to: "preferred", feeds: 2 }, description: "次の2回、普通の食べ物を好物として食べられる。" },
];

export const DISCOVERIES: readonly DiscoveryDef[] = [
    { key: "essence_of_renewal", name: "再生の本質", nameEn: "Essence of Renewal", enhancement: "dew_of_renewal", description: "「再生のしずく」が使えるようになる。" },
    { key: "art_of_rejuvenation", name: "若返りの術", nameEn: "Art of Rejuvenation", enhancement: "elixir_of_renewal", description: "「再生のエリクサー」が使えるようになる。" },
    { key: "principle_of_momentum", name: "勢いの原理", nameEn: "Principle of Momentum", enhancement: "crystal_of_momentum", description: "「勢いの結晶」が使えるようになる。" },
    { key: "principle_of_ascension", name: "飛躍の原理", nameEn: "Principle of Ascension", enhancement: "shard_of_ascension", description: "「飛躍のかけら」が使えるようになる。" },
    { key: "echoes_of_the_past", name: "過去のこだま", nameEn: "Echoes of the Past", enhancement: "fragment_of_time", description: "「時のかけら」が使えるようになる。" },
    { key: "secrets_of_continuity", name: "継続の秘密", nameEn: "Secrets of Continuity", enhancement: "hourglass_of_eternity", description: "「永遠の砂時計」が使えるようになる。" },
    { key: "art_of_adaptation", name: "適応の術", nameEn: "Art of Adaptation", enhancement: "leaf_of_harmony", description: "「調和の葉」が使えるようになる。" },
    { key: "art_of_resonance", name: "共鳴の術", nameEn: "Art of Resonance", enhancement: "gem_of_affection", description: "「愛情の宝石」が使えるようになる。" },
];

// ---- lookups ------------------------------------------------------------------------------------

export type ItemKind = "food" | "ingredient" | "recipe" | "enhancement" | "discovery";

const byKey = <T extends { key: string }>( list: readonly T[] ) => new Map( list.map( item => [ item.key, item ] ) );

export const FOOD_BY_KEY = byKey( FOODS );
export const INGREDIENT_BY_KEY = byKey( INGREDIENTS );
export const RECIPE_BY_KEY = byKey( RECIPES );
export const ENHANCEMENT_BY_KEY = byKey( ENHANCEMENTS );
export const DISCOVERY_BY_KEY = byKey( DISCOVERIES );

/** Folder of each kind under public/items (icons are `<folder>/<key>.png`). */
export const ITEM_IMAGE_FOLDER: Record<ItemKind, string> = {
    food: "foods",
    ingredient: "ingredients",
    recipe: "recipes",
    enhancement: "enhancements",
    discovery: "discoveries",
};

export const itemImage = ( kind: ItemKind, key: string ) => `/items/${ITEM_IMAGE_FOLDER[kind]}/${key}.png`;

export const ITEM_KIND_LABEL: Record<ItemKind, string> = {
    food: "基本の食べ物",
    ingredient: "補助食材",
    recipe: "レシピ",
    enhancement: "強化アイテム",
    discovery: "発見",
};

export const RARITY_LABEL: Record<EnhancementRarity, string> = { standard: "スタンダード", rare: "レア" };

/** Kind of a key that can be held as a quantity (foods, ingredients, enhancements). */
export function stockKindOf( key: string ): "food" | "ingredient" | "enhancement" | null {

    if( FOOD_BY_KEY.has( key ) ) return "food";
    if( INGREDIENT_BY_KEY.has( key ) ) return "ingredient";
    if( ENHANCEMENT_BY_KEY.has( key ) ) return "enhancement";
    return null;

}

export function itemName( kind: ItemKind, key: string ): string {

    const map = { food: FOOD_BY_KEY, ingredient: INGREDIENT_BY_KEY, recipe: RECIPE_BY_KEY, enhancement: ENHANCEMENT_BY_KEY, discovery: DISCOVERY_BY_KEY }[ kind ];
    return map.get( key )?.name ?? key;

}

/** Recipes that use a food or an ingredient. */
export const recipesUsing = ( key: string ) => RECIPES.filter( r => r.food === key || r.ingredient === key );
