"use client"

import { useAtom } from "jotai"
import { lvAtom } from "./character-xp-bar"
import { cn } from "@/lib/utils"

/** Smallest gap between two dots, in % of the line (Figma: 39px dots on a 407px line). */
const MIN_GAP = 12.5;

/** Dot positions in % of the line: proportional to the level, pushed apart so the numbers never touch. */
function positionsOf( levels: number[] ): number[] {

    const first = levels[0];
    const last = levels[levels.length - 1];
    const span = Math.max( 1, last - first );
    const raw = levels.map( lv => ( ( lv - first ) / span ) * 100 );

    const out: number[] = [];
    raw.forEach( ( p, i ) => out.push( i === 0 ? 0 : Math.max( p, out[ i - 1 ] + MIN_GAP ) ) );

    // pushing may run past the end: squeeze everything back into the line
    const end = out[ out.length - 1 ];
    return end > 100 ? out.map( p => ( p / end ) * 100 ) : out;

}

/**
 * Figma `GROWTH`: the growth stages of the character on a line. Solid and teal up to the current stage,
 * dashed beyond; the current stage's dot has a teal ring.
 */
const CharacterGrowthStep = ( { growth_step, className }: { growth_step: Record<number, number>, className?: string } ) => {

    const [ level ] = useAtom( lvAtom );

    const levels = Object.keys( growth_step ).map( Number ).filter( Number.isFinite ).sort( ( a, b ) => a - b );
    if( levels.length === 0 ) return null;

    const positions = positionsOf( levels );
    const current = levels.reduce( ( best, lv, i ) => level >= lv ? i : best, 0 );
    const done = positions[ current ];

    return (
        <div role="img" aria-label={`成長段階: ${levels.join("・")}`} className={cn( "relative h-[clamp(1.75rem,2.03vw,2.4375rem)] w-[min(21.2vw,40dvh)]", className )}>

            <div aria-hidden className="absolute top-1/2 right-0 left-0 h-0 -translate-y-1/2 border-t-[3px] border-dashed border-white/55"/>
            <div aria-hidden className="absolute top-1/2 left-0 h-[3px] -translate-y-1/2 rounded-full bg-teal transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${done}%` }}/>

            { levels.map( ( lv, i ) => (
                <span key={lv} style={{ left: `${positions[ i ]}%` }}
                    className={cn(
                        "absolute top-1/2 flex aspect-square h-full -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[clamp(.7rem,.83vw,1rem)] leading-none font-black text-white tabular-nums",
                        i === current ? "border-2 border-teal bg-dark" : "bg-panel",
                    )}>
                    {lv}
                </span>
            ) ) }

        </div>
    )
}

export default CharacterGrowthStep
