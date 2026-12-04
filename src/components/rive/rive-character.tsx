"use client"

/**
 * The project character (Rive). Files: public/character/rive/<rive_model>/stage<N>.riv, one per
 * growth stage, each with the state machine `Stage` and the triggers
 * idle / working / happy / fail / encouraged / flexing / evolve.
 *
 * The stage follows `level` (pages with an XP bar pass its displayed level). When the level
 * crosses into a new stage while `animating` (the XP bar is playing a gain), the current file plays
 * `evolve` (which ends on the next stage's idle) and then the next stage's file is loaded.
 * Otherwise (first render, skip) the file just swaps.
 */

import { Rive, useRive, useStateMachineInput } from "@rive-app/react-canvas";
import { RefObject, useEffect, useImperativeHandle, useRef, useState } from "react";
import { getRiveStage, riveFileOf } from "@/lib/character/level";

/** Triggers of the `Stage` state machine. */
export type RiveReaction = "idle" | "working" | "happy" | "fail" | "encouraged" | "flexing";

const TRIGGERS = [ "idle", "working", "happy", "fail", "encouraged", "flexing", "evolve" ] as const;
type TriggerName = typeof TRIGGERS[ number ];

/** Length of the `evolve` animation in the stage files (ms). */
export const RIVE_EVOLVE_MS = 3333;

const STATE_MACHINE = "Stage";

// Suppress deprecation warnings from state machine inputs of Rive
Rive.suppressDeprecationWarnings = [ "state-machine-inputs" ];

type RiveCharacterSource = Pick<Character, "rive_model" | "rive_stage_levels"> | null | undefined;

interface RiveCharacterProps extends React.HTMLAttributes<HTMLDivElement> {

    ref: RefObject<RiveCharacterHandle | null>;
    className?: string;
    character: RiveCharacterSource;
    /** Level to show (the XP bar's displayed level while it animates). */
    level: number;
    /** The XP bar is animating a gain: stage changes play the evolution. */
    animating?: boolean;
    /** Changes when the user skips the XP animation (cuts a running evolution short). */
    skipToken?: number;
    /** Called every time a stage file is ready (also after an evolution). */
    onRiveReady?: () => void;

}

export interface RiveCharacterHandle {

    /** true: working loop (an active task), false: idle. */
    setHandsUp: ( value: boolean ) => void;
    fireSuccess: () => void;
    fireFail: () => void;
    react: ( reaction: RiveReaction ) => void;

}

type Fire = ( name: TriggerName ) => void;

/** One stage file. Remounted (key) when the file changes, so every file gets a fresh Rive instance. */
function RiveStageCanvas( { src, onFire }: { src: string; onFire: ( fire: Fire | null ) => void } ) {

    const { rive, RiveComponent } = useRive( { src, stateMachines: STATE_MACHINE, autoplay: true } );

    const idle = useStateMachineInput( rive, STATE_MACHINE, "idle" );
    const working = useStateMachineInput( rive, STATE_MACHINE, "working" );
    const happy = useStateMachineInput( rive, STATE_MACHINE, "happy" );
    const fail = useStateMachineInput( rive, STATE_MACHINE, "fail" );
    const encouraged = useStateMachineInput( rive, STATE_MACHINE, "encouraged" );
    const flexing = useStateMachineInput( rive, STATE_MACHINE, "flexing" );
    const evolve = useStateMachineInput( rive, STATE_MACHINE, "evolve" );

    useEffect( () => {

        if( !rive || !idle || !happy ) return;

        const inputs = { idle, working, happy, fail, encouraged, flexing, evolve };
        onFire( name => inputs[name]?.fire() );

        return () => onFire( null );

    }, [ rive, idle, working, happy, fail, encouraged, flexing, evolve ] );

    return <RiveComponent/>;

}

const RiveCharacter = ( { ref, character, level, animating = false, skipToken: skipCount = 0, className = "", onRiveReady = () => {}, ...eventProps }: RiveCharacterProps ) => {

    const target = getRiveStage( level, character?.rive_stage_levels ).stage;

    // the stage whose file is shown (lags behind `target` while evolving)
    const [ fileStage, setFileStage ] = useState( target );
    // the shown file has loaded (its triggers can fire)
    const [ ready, setReady ] = useState( false );

    // Evolutions play only during an XP animation that wasn't skipped: remember the skip count at
    // the start of the animation (state adjusted during render, React's documented pattern)
    const [ animStartSkip, setAnimStartSkip ] = useState<number | null>( null );
    if( animating && animStartSkip === null ) setAnimStartSkip( skipCount );
    if( !animating && animStartSkip !== null ) setAnimStartSkip( null );
    const canEvolve = animating && animStartSkip === skipCount;

    const fireRef = useRef<Fire | null>( null );
    const pending = useRef<{ stage: number; skip: number; timer: ReturnType<typeof setTimeout> } | null>( null );

    useEffect( () => {

        const clear = () => { if( pending.current ) clearTimeout( pending.current.timer ); pending.current = null; };

        if( target === fileStage ) { clear(); return; }

        // an evolution is playing: let it finish (the XP bar is faster than the evolution), unless skipped
        if( target > fileStage && pending.current && pending.current.skip === skipCount ) return;

        if( target > fileStage && canEvolve ) {

            // one stage at a time: evolve this file into the next stage, then load it
            const next = fileStage + 1;
            clear();

            // wait until the file is loaded (re-runs on `ready`, or swaps if the animation ends first)
            if( !ready || !fireRef.current ) return;

            fireRef.current( "evolve" );
            pending.current = { stage: next, skip: skipCount, timer: setTimeout( () => { pending.current = null; setReady( false ); setFileStage( next ); }, RIVE_EVOLVE_MS ) };
            return;

        }

        // no animation (first render, skip, level going down): just show the right file
        clear();
        setReady( false );
        setFileStage( target );

    }, [ target, fileStage, canEvolve, ready, skipCount ] );

    useEffect( () => () => { if( pending.current ) clearTimeout( pending.current.timer ); }, [] );

    useImperativeHandle( ref, () => ( {
        setHandsUp: ( value: boolean ) => fireRef.current?.( value ? "working" : "idle" ),
        fireSuccess: () => fireRef.current?.( "happy" ),
        fireFail: () => fireRef.current?.( "fail" ),
        react: ( reaction: RiveReaction ) => fireRef.current?.( reaction ),
    } ), [] );

    const src = riveFileOf( character?.rive_model, fileStage );

    return (

        <div className={`${className} aspect-square`} {...eventProps}>

            <RiveStageCanvas key={src} src={src} onFire={ fire => { fireRef.current = fire; setReady( !!fire ); if( fire ) onRiveReady(); } }/>

        </div>

    )

}

export default RiveCharacter
