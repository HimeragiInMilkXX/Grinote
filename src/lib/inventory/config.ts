/**
 * Inventory system tuning (MVP 7.5). Every number of the feeding / loot / effect rules lives here.
 * The items themselves (names, categories, recipes, enhancements) are in ./catalog.ts.
 * See docs/inventory-system.md for what each value does.
 *
 * Changing a value only affects actions from now on: past loot and feeding are stored as
 * snapshots (records.loot, inventory_events.payload) and never recomputed.
 */
export const INVENTORY_CONFIG = {

    /** Stored with every loot snapshot (records.loot.version). Bump when the loot rules change. */
    lootVersion: 1,

    // ---- feeding ----------------------------------------------------------------------------

    /** XP of one basic food before preference and saturation. */
    foodBaseXp: 50,
    /** XP of one supplementary ingredient eaten alone (no preference, no saturation). */
    ingredientXp: 10,
    /** Preference multipliers of basic food XP. */
    preferenceMultiplier: { preferred: 1.3, neutral: 1.0, disliked: 0.9 },

    // ---- saturation (per food category) -------------------------------------------------------

    /** Highest saturation. Efficiency = 100 - saturation (%), so 80 = 20% efficiency at worst. */
    saturationMax: 80,
    /** Saturation added each time `saturationFeedsPerStep` feeds of one category are reached. */
    saturationStep: 15,
    /** Feeds of the same category per saturation step. */
    saturationFeedsPerStep: 2,
    /** Saturation removed from every category when a task is completed. */
    saturationDecayPerTask: 10,
    /** Saturation removed from every category per full hour. */
    saturationDecayPerHour: 10,

    // ---- loot per completed task ------------------------------------------------------------

    /** Basic foods per task; each rolls "preferred" with the performance chance. */
    lootFoodCount: 2,
    /** Supplementary ingredients per task; each rolls "fits a recipe" with the AI effort chance. */
    lootIngredientCount: 2,
    /** Ingredient chance when the task has no AI analysis (0..1). */
    noAiIngredientChance: 0.5,
    /** Sum of time bonuses (time factor - 1) that gives one "pick a recipe or discovery" reward. */
    timeBonusPerChoice: 5,
    /** Every N-th project streak day: 1 undiscovered discovery. */
    streakDiscoveryEvery: 5,
    /** Every N-th project streak day: 1 enhancement (preferring discovered ones). */
    streakEnhancementEvery: 10,
    /** Every N-th task of today's task streak: 1 recipe. */
    dailyRecipeEvery: 2,
    /** Every N-th task of today's task streak: 1 recipe + 1 ingredient (replaces the reward above). */
    dailyRecipeIngredientEvery: 4,
    /** Chance of each rarity when an enhancement is rolled (must sum to 1). */
    rarityDropRate: { standard: 0.85, rare: 0.15 },
    /** Basic foods the user picks when an enhancement of this rarity overflows its holding limit. */
    overflowFoodPicks: { standard: 1, rare: 2 },
    /** Foods the user picks when a "pick a recipe or discovery" reward has nothing left to pick. */
    exhaustedChoiceFoodPicks: 2,

    // ---- streak restore ---------------------------------------------------------------------

    /** A lost streak must have been at least this long to be restorable. */
    streakRestoreMinLost: 2,

    // ---- starter pack (given once, when the project tutorial is finished) ---------------------

    starterPack: { foods: 2, ingredients: 1 } as { foods: number; ingredients: number },

    // ---- UI -----------------------------------------------------------------------------------

    /** History entries loaded on the character page. */
    historyLimit: 50,

} as const;

export type InventoryConfig = typeof INVENTORY_CONFIG;
