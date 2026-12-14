import { buildLevelCurve, getGrowthStage, getLevelState, totalXpAtLevel, type GrowthStep } from "./level";

export const CHARACTER_LEVEL_CAP = 50;
export const CHARACTER_SLOT_LIMIT = 3;

export interface ProjectCharacter {
    id: string;
    project_id: string;
    user_id: string;
    character_id: number;
    given_name: string;
    name_changed_at: string | null;
    slot: number;
    is_active: boolean;
    growth_xp: number;
    xp_cap: number;
    level: number;
    lifetime_xp: number;
    received_xp: number;
    overflow_xp: number;
    version: number;
    acquired_at: string;
    evolved_at: string | null;
    characters: Character;
}

export function characterXpCap( steps?: GrowthStep | null ): number {

    return totalXpAtLevel( CHARACTER_LEVEL_CAP, buildLevelCurve( steps ) );

}

export function activeCharacterOf( roster: readonly ProjectCharacter[] ): ProjectCharacter {

    const active = roster.find( character => character.is_active );
    if( !active ) throw new Error( "使用中のキャラクターが見つかりません。" );
    return active;

}

export function splitCharacterAward( amount: number, growthXp: number, cap: number ) {

    const growth = Math.min( amount, Math.max( 0, cap - growthXp ) );
    return { growth, overflow: amount - growth };

}

export function characterAward( character: ProjectCharacter, amount: number ) {

    const before = Number( character.growth_xp );
    const cap = Number( character.xp_cap );
    const { growth, overflow } = splitCharacterAward( amount, before, cap );
    const after = before + growth;
    const levelAfter = after === cap ? CHARACTER_LEVEL_CAP
        : Math.min( CHARACTER_LEVEL_CAP - 1, getLevelState( after, buildLevelCurve( character.characters.growth_step ) ).level );
    return { before, after, levelAfter, overflow };

}

export function highestRosterGrowthStage( roster: readonly { level: number; characters: { growth_step: GrowthStep } }[] ) {

    const stages = roster.map( character => getGrowthStage( character.level, character.characters.growth_step ) );
    return stages.reduce( ( best, next ) => next.stage > best.stage ? next : best, stages[0] ?? getGrowthStage( 1, undefined ) );

}

export function allowedCharacterSlots( roster: readonly Pick<ProjectCharacter, "evolved_at">[] ): number {

    return Math.min( CHARACTER_SLOT_LIMIT, 1 + roster.filter( character => character.evolved_at !== null ).length );

}

export function transferableOverflow( requested: number, balance: number, growthXp: number, cap: number ): number {

    return Math.max( 0, Math.min( requested, balance, cap - growthXp ) );

}
