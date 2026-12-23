"use client"

import { Progress, ProgressLabel } from "@/components/ui/progress"
import { Button } from "@/components/ui/button";
import gsap from "gsap"
import { RefObject, useEffect, useImperativeHandle, useRef, useState } from "react";
import { atom, useSetAtom } from "jotai";
import { FastForward } from "lucide-react";
import { useCharacterLevel } from "@/hooks/useCharacterLevel";
import { CHARACTER_LEVEL_CAP } from "@/lib/character/roster";
import { getLevelState, type GrowthStep, type XpGainPlan, type XpGainSegment } from "@/lib/character/level";

type CharacterXPBarProps = {

    ref: RefObject<CharacterXPBarHandle | null>;
    /** Total XP to start from (the level is derived from it). */
    initTotalXp: number;
    growth_step: GrowthStep;
    /** Called once per level-up during the animation. */
    onLevelUp?: ( newLevel: number ) => void;
    /** The level on screen changed (drives the Rive stage). */
    onDisplayLevelChange?: ( level: number ) => void;
    /** An XP gain animation started / finished. */
    onAnimatingChange?: ( animating: boolean ) => void;
    /** The user pressed スキップ. */
    onSkip?: () => void;
    /** `figma`: "Lv.N" + a plain bar (no numbers, no skip button; the page skips by double click). */
    appearance?: "default" | "figma";

}

export interface CharacterXPBarHandle {

    /** Adds XP locally, animates the bar segment by segment, returns the plan. Saves nothing. */
    playXpGain: ( xp_gained: number ) => XpGainPlan;
    /** Snaps the bar to a total XP without animation. */
    setTotalXp: ( total_xp: number ) => void;
    /** Jumps to the end of the running animation. */
    skip: () => void;

}

// FOR GROWTHSTEP DISPLAY
export const lvAtom = atom(0);

/** Seconds a full bar takes to fill. */
const FULL_BAR_SECONDS = 1;

const CharacterXPBar = ( { ref, initTotalXp, growth_step, onLevelUp, onDisplayLevelChange, onAnimatingChange, onSkip, appearance = "default" }: CharacterXPBarProps ) => {

    const { curve, gainXp, setTotalXp, state } = useCharacterLevel( initTotalXp, growth_step );

    // What's on screen (lags behind the real state while animating)
    const [ progress, setProgress ] = useState( state.progress * 100 );
    const [ displayLv, setDisplayLv ] = useState( state.level );
    const [ displayXp, setDisplayXp ] = useState( { into: state.xpIntoLevel, need: state.xpForNextLevel } );
    const [ animating, setAnimating ] = useState( false );

    // UPDATE GLOBAL LEVEL PRESENTATION
    const setLvAtom = useSetAtom( lvAtom );
    useEffect( () => { setLvAtom( displayLv ); onDisplayLevelChange?.( displayLv ); }, [ displayLv ] );
    useEffect( () => { onAnimatingChange?.( animating ); }, [ animating ] );


    // -- START OF ANIMATION --
    const valueRef = useRef( { progress: state.progress } )
    const timelineRef = useRef<gsap.core.Timeline | null>(null);

    function queueSegment( segment: XpGainSegment ) {

        if( !timelineRef.current ) {
            timelineRef.current = gsap.timeline({ onComplete: () => { timelineRef.current = null; setAnimating( false ); } } );
            setAnimating( true );
        }

        timelineRef.current.fromTo( valueRef.current, { progress: segment.from }, { progress: segment.to,
            duration: Math.max( 0.15, ( segment.to - segment.from ) * FULL_BAR_SECONDS ),
            ease: 'none',
            onStart: () => setDisplayLv( segment.level ),
            onUpdate: () => { setProgress( valueRef.current.progress * 100 ); },
            onComplete: () => {
                if( !segment.levelUp ) return;
                setProgress( 0 );
                setDisplayLv( segment.level + 1 );
                onLevelUp?.( segment.level + 1 );
            }
        })

    }

    function playXpGain( xp_gained: number ) {

        const plan = gainXp( xp_gained );

        plan.segments.forEach( queueSegment );
        timelineRef.current?.call( () => setDisplayXp( { into: plan.after.xpIntoLevel, need: plan.after.xpForNextLevel } ) );

        return plan;

    }

    function snapTo( total_xp: number ) {

        timelineRef.current?.kill();
        timelineRef.current = null;
        setAnimating( false );

        setTotalXp( total_xp );

        const next = getLevelState( total_xp, curve );
        valueRef.current.progress = next.progress;
        setProgress( next.progress * 100 );
        setDisplayLv( next.level );
        setDisplayXp( { into: next.xpIntoLevel, need: next.xpForNextLevel } );

    }

    /** Runs the rest of the timeline instantly (every callback still fires once, in order). */
    function skip() {

        const timeline = timelineRef.current;
        if( !timeline ) return;
        onSkip?.();
        timeline.progress( 1 );

    }
    // -- END OF ANIMATION --

    // No timeline kill on unmount: Strict Mode's simulated unmount would cancel the reward
    // animation that the parent already started (and only starts once).

    // EXPOSED FUNCTIONS
    useImperativeHandle( ref, () => ( { playXpGain, setTotalXp: snapTo, skip } ) )

    const capped = displayLv >= CHARACTER_LEVEL_CAP;

    if( appearance === "figma" ) {

        const percent = capped ? 100 : progress;

        // Figma `XP`: Lv.N in 32px and an 18px white track with a teal fill; the exact numbers are in the tooltip
        return (
            <div className="flex w-full items-center gap-[1.2vw]" title={ capped ? "レベル上限" : `${Math.floor( displayXp.into )} / ${displayXp.need} XP` }>
                <span className="text-[clamp(1.1rem,1.67vw,2rem)] leading-none whitespace-nowrap text-white tabular-nums">Lv.{Math.min( displayLv, CHARACTER_LEVEL_CAP )}</span>
                <div role="progressbar" aria-label="経験値" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round( percent )} className="h-[clamp(.75rem,1.7dvh,1.125rem)] flex-1 overflow-hidden rounded-full bg-white">
                    <div className="h-full rounded-full bg-teal" style={{ width: `${percent}%` }}/>
                </div>
            </div>
        );

    }

    return (
        <div className="flex items-center gap-2 w-full">
            <Progress value={capped ? 100 : progress} className="w-full [&>div>div]:transition-none!">
                <ProgressLabel>Lv.{Math.min( displayLv, CHARACTER_LEVEL_CAP )}</ProgressLabel>
                <span className="ml-auto text-sm text-muted-foreground tabular-nums">{ capped ? "レベル上限" : `${Math.floor( displayXp.into )} / ${displayXp.need} XP` }</span>
            </Progress>
            { animating && (
                <Button size="sm" variant="outline" className="shrink-0 cursor-pointer" onClick={skip}>
                    <FastForward/> スキップ
                </Button>
            )}
        </div>
    )

}

export default CharacterXPBar
