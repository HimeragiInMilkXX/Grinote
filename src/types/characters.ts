type Character = {

    id: number;
    name: string;
    group: string;
    description: string;
    /** Level -> XP per level-up from that level on (XP curve and the reward's growth stage). */
    growth_step: Record<number, number>;
    /** Food keys (src/lib/inventory/catalog.ts) the character loves / dislikes. */
    preferred_foods: string[];
    disliked_foods: string[];
    /** Rive rig folder: public/character/rive/<rive_model>/stage<N>.riv */
    rive_model: string;
    /** Level each Rive stage starts at (stage1 = first entry). */
    rive_stage_levels: number[];
    /** File in public/character/thumbnail/ (null = "<rive_model>.png"). */
    thumbnail: string | null;

}

/** Columns selected when listing characters to pick from. */
type CharacterSummary = Pick<Character, "id" | "name" | "group" | "description" | "preferred_foods" | "disliked_foods" | "rive_model" | "thumbnail"> & Partial<Pick<Character, "growth_step" | "rive_stage_levels">>
