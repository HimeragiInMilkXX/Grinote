"use client";

import RiveCharacter, { RiveCharacterHandle } from "@/components/rive/rive-character";
import { useCallback, useEffect, useRef, useState } from "react";
import { getLevelState, buildLevelCurve } from "@/lib/character/level";
import CharacterXPBar, { CharacterXPBarHandle } from "./character-xp-bar";
import { markRewardShown } from "@/app/project/[projectId]/(ready)/task_complete/serverActions";
import { OnAirRecord } from "@/types/records";
import { useTutorialStep } from "@/hooks/useTutorialStep";

import type { ProjectCharacter } from "@/lib/character/roster";

type TaskCompleteCharacterProps = {

    record: OnAirRecord;
    character: ProjectCharacter;
    /** Total XP the bar starts at. */
    initTotalXp: number;
    /** XP to animate on top of it (0 = show the final state, e.g. on a revisit). */
    xpGained: number;

}

/**
 * Plays the reward animation. The XP was already saved at completion, so nothing here writes XP;
 * it only marks the animation as shown.
 */
const TaskCompleteCharacter = ( { record, character, initTotalXp, xpGained }: TaskCompleteCharacterProps ) => {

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
        <div className="flex flex-col items-center gap-2">
            {/* capped: at full column width the character alone was taller than the screen */}
            <RiveCharacter character={character.characters} level={level} animating={animating} skipToken={skipToken}
                ref={riveCharacterRef} className="size-[min(34dvh,18rem)]" onRiveReady={onRiveReady}/>
            <CharacterXPBar ref={characterXPBarRef} initTotalXp={initTotalXp} growth_step={character.characters.growth_step}
                onLevelUp={() => riveCharacterRef.current?.fireSuccess()}
                onDisplayLevelChange={setLevel} onAnimatingChange={setAnimating} onSkip={() => setSkipToken( t => t + 1 )}/>
        </div>
    )
}

export default TaskCompleteCharacter
