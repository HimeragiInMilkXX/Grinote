import { cn } from "@/lib/utils";
import type { CSSProperties, ReactNode } from "react";

/**
 * Edges of the right-hand diagonal panel of the project screens, in % of the 1920×1080 artwork:
 * `bottom` is where the slanted edge meets the bottom of the window, `top` where it meets the top.
 * `narrow` = tree / journey frames, `wide` = dashboard / schedule frames (Figma `Rectangle 27`).
 */
export const TRAPEZIUM_SHAPES = {
    narrow: { bottom: 56.15, top: 67.5 },
    wide: { bottom: 52.3, top: 64.7 },
    /** materials frames (Figma `Rectangle 27`, 555.5px wide at x = 1364: same 239.67px slant as the other shapes) */
    materials: { bottom: 71.04, top: 83.52 },
    /** settings frames (Figma `Rectangle 27`, 674px wide at x = 1246: its slanted edge ends at x ≈ 1421 at the top) */
    settings: { bottom: 64.9, top: 74.0 },
    /** the timer picker (Figma `Rectangle 27` of `OnAir / SelectTimer`: its slanted edge starts at 46.82 % of the width) */
    timer: { bottom: 46.82, top: 59.3 },
    /** the task complete screen (Figma `Background / Shape1`: 1114px wide from x = 806, edge ≈ 288px slanted) */
    complete: { bottom: 42.0, top: 57.0 },
    /** roadmap counselling (Figma `Background / RightDiagonalPanel`: bottom 42.81%, same 239.67px slant) */
    counselling: { bottom: 42.81, top: 55.29 },
    /** new project ChooseCharacter (Figma `Rectangle 27`: 950px wide from x = 970, same 239.67px slant) */
    wizardRight: { bottom: 50.52, top: 63.0 },
} as const;

export type TrapeziumShape = keyof typeof TRAPEZIUM_SHAPES;

type Props = {
    shape?: TrapeziumShape;
    /** Slides the panel 1/3 of its width out of the window (the tree parks it when no task is selected). */
    parked?: boolean;
    className?: string;
    /** Classes of the content box (the part that stays inside the slanted edge). */
    contentClassName?: string;
    style?: CSSProperties;
    children?: ReactNode;
};

/**
 * Figma `Rectangle 27`: the plum diagonal panel on the right of a project screen. It paints itself (clip-path) and
 * its content box is the rectangle to the right of the slanted edge's lowest point, so content never has to know the slant.
 * The wrapper ignores the pointer; only the painted part and the content box catch it.
 */
export default function TrapeziumPanel( { shape = "narrow", parked = false, className, contentClassName, style, children }: Props ) {

    const { bottom, top } = TRAPEZIUM_SHAPES[ shape ];
    const width = 100 - bottom;
    const slant = ( top - bottom ) / width * 100;

    return (

        <div
            className={cn( "pointer-events-none absolute inset-y-0 right-0 z-5 transition-transform duration-500 ease-out motion-reduce:transition-none", parked && "translate-x-1/3", className )}
            style={{ width: `${width}%`, ...style }}
        >

            <div aria-hidden className="pointer-events-auto absolute inset-0 bg-panel" style={{ clipPath: `polygon(${slant}% 0, 100% 0, 100% 100%, 0 100%)` }}/>

            {/* the content box starts right of the slant's widest point so text never crosses the diagonal */}
            <div className={cn( "pointer-events-auto absolute inset-y-0 right-0", contentClassName )} style={{ left: `${slant}%` }}>
                {children}
            </div>

        </div>

    );

}

/** The plain plum scene behind a project screen (the canvas of the tree draws its own on top). */
export function ProjectScene( { className, children }: { className?: string; children: ReactNode } ) {

    return <div className={cn( "relative isolate h-dvh w-full overflow-hidden bg-plum", className )}> {children} </div>;

}
