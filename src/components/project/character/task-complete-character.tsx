"use client";

import RiveCharacter, { RiveCharacterHandle } from "@/components/rive/rive-character";
import { useCallback, useEffect, useRef, useState } from "react";
import { getLevelState, buildLevelCurve } from "@/lib/character/level";
import CharacterXPBar, { CharacterXPBarHandle } from "./character-xp-bar";
import { markRewardShown } from "@/app/project/[projectId]/(ready)/task_complete/serverActions";
import { OnAirRecord } from "@/types/records";
import { useTutorialStep } from "@/hooks/useTutorialStep";
import { useDoubleClickSkip } from "@/hooks/use-double-click-skip";

import type { ProjectCharacter } from "@/lib/character/roster";

type TaskCompleteCharacterProps = {

    record: OnAirRecord;
    character: ProjectCharacter;
    /** Total XP the bar starts at. */
    initTotalXp: number;
    /** XP to animate on top of it (0 = show the final state, e.g. on a revisit). */
    xpGained: number;
    /** catalog name of the character (AXIOS) and the project's own name for it (オスカー) */
    characterName: string;
    givenName: string;

}

/**
 * Plays the reward animation. The XP was already saved at completion, so nothing here writes XP;
 * it only marks the animation as shown.
 */
const TaskCompleteCharacter = ( { record, character, initTotalXp, xpGained, characterName, givenName }: TaskCompleteCharacterProps ) => {

    // For onboarding
    const completeTutorialStep = useTutorialStep( record.project_id );

    const riveCharacterRef = useRef<RiveCharacterHandle>(null);

    const characterXPBarRef = useRef<CharacterXPBarHandle>(null);

    const [ level, setLevel ] = useState( () => getLevelState( initTotalXp, buildLevelCurve( character.characters?.growth_step ) ).level );
    const [ animating, setAnimating ] = useState( false );
    const [ skipToken, setSkipToken ] = useState( 0 );

    useEffect( () => {

        completeTutorialStep( 3 )

    }, [])

    // two quick clicks anywhere skip the running XP / level-up animation (docs/ui-migration.md Q105)
    useDoubleClickSkip( animating, () => characterXPBarRef.current?.skip() );

    // The XP gain starts once the character file is loaded (so a stage change can play its
    // evolution), or after a short wait if it doesn't load.
    const played = useRef<boolean>(false);

    const playReward = useCallback( () => {

        if( played.current ) return;
        played.current = true;

        if( xpGained > 0 ) characterXPBarRef.current?.playXpGain( xpGained );

    }, [])

    const onRiveReady = useCallback( () => {

        riveCharacterRef.current?.fireSuccess();
        playReward();

    }, [])

    useEffect( () => {

        const fallback = setTimeout( playReward, 2000 );

        if( !record.reward_redeemed ) markRewardShown( record.id, record.project_id ).catch( () => {} );

        return () => clearTimeout( fallback );

    }, [])

    return (
        <div className="flex w-full flex-col items-center gap-[1.4dvh]">
            {/* Figma `Section / CharacterCelebration` */}
            <RiveCharacter character={character.characters} level={level} animating={animating} skipToken={skipToken}
                ref={riveCharacterRef} className="h-[46dvh] w-[min(37.7vw,66dvh)]" onRiveReady={onRiveReady}/>

            <h2 className="text-center text-[clamp(1.75rem,3.33vw,4rem)] leading-tight font-normal text-white">
                {characterName} ー <span className="font-black text-teal">{givenName}</span>
            </h2>

            <div className="w-[min(30.9vw,60dvh)]">
                <CharacterXPBar ref={characterXPBarRef} appearance="figma" initTotalXp={initTotalXp} growth_step={character.characters.growth_step}
                    onLevelUp={() => riveCharacterRef.current?.fireSuccess()}
                    onDisplayLevelChange={setLevel} onAnimatingChange={setAnimating} onSkip={() => setSkipToken( t => t + 1 )}/>
            </div>
        </div>
    )
}

export default TaskCompleteCharacter
