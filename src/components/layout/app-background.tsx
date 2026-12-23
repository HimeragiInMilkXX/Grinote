import { cn } from "@/lib/utils";

/** A rotated watermark word. `left` / `top` are the word's centre, in % of the 1920×1080 artwork. */
export type Watermark = { text: string; left: string; top: string };

const DEFAULT_WATERMARKS: readonly Watermark[] = [
    { text: "GRINOTE GRINOTE", left: "19.7%", top: "55.6%" },
    { text: "SYSTEM SYSTEM", left: "36.3%", top: "38.2%" },
];

type Props = {
    /** `Standard` = three trapezia + watermarks; `TwoToneSplit` = minimal loading screens; `Shape` = the single diagonal panel of the global pages. */
    variant?: "Standard" | "TwoToneSplit" | "Shape";
    /** `Shape`: which side the dark panel is on (Figma `Background / Shape1`: right on calendar / account, mirrored on the project list). */
    shapeSide?: "left" | "right";
    /** Watermark words of the `Standard` variant (default: GRINOTE / SYSTEM). The auth screens use their own words. */
    watermarks?: readonly Watermark[];
    /** `Standard`: how many of the three trapezia are drawn (the task report peels one off per step; default all three). */
    layers?: 1 | 2 | 3;
    className?: string;
};

const WATERMARK = "absolute -translate-x-1/2 -translate-y-1/2 -rotate-[77.58deg] text-[11.25cqw] leading-none font-black tracking-[0.03em] whitespace-nowrap text-white/14 select-none [text-shadow:0.73cqw_0.63cqw_0.21cqw_#00000014]";

/**
 * Figma `Background / ThreeTrapezium` (1920×1080). Fills its positioned parent behind the content.
 * The artwork keeps its 16:9 shape and is anchored to the right, so narrower viewports crop it from the left.
 */
export default function AppBackground( { variant = "Standard", shapeSide = "right", watermarks = DEFAULT_WATERMARKS, layers = 3, className }: Props ) {

    if( variant === "Shape" ) return (

        // 1031×1080 panel of the 1920×1080 artwork with the same 239.67px slant as the trapezia, as viewport percentages
        <div aria-hidden className={cn( "pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-[#71385f]", className )}>
            <div
                className="absolute inset-0 bg-panel"
                style={{ clipPath: shapeSide === "left" ? "polygon(0 0, 41.2% 0, 53.7% 100%, 0 100%)" : "polygon(60.3% 0, 100% 0, 100% 100%, 46.3% 100%)" }}
            />
        </div>

    );

    return (

        <div aria-hidden className={cn( "pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-[#71385f]", className )}>

            <div className="@container absolute inset-y-0 right-0 aspect-video h-full min-w-full">

                { variant === "TwoToneSplit" ? (

                    // eslint-disable-next-line @next/next/no-img-element
                    <img src="/shell/background/two-tone-split.svg" alt="" className="absolute inset-0 size-full max-w-none"/>

                ) : (

                    <>
                        {/* eslint-disable @next/next/no-img-element */}
                        <img src="/shell/background/trapezium-left.svg" alt="" className="absolute inset-y-0 right-0 h-full max-w-none" style={{ left: "21.2%", width: "78.8%" }}/>
                        { layers >= 2 && <img src="/shell/background/trapezium-mid.svg" alt="" className="absolute inset-y-0 right-0 h-full max-w-none" style={{ left: "34.84%", width: "65.16%" }}/> }
                        { layers >= 3 && <img src="/shell/background/trapezium-right.svg" alt="" className="absolute inset-y-0 right-0 h-full max-w-none" style={{ left: "48.8%", width: "51.2%" }}/> }
                        {/* eslint-enable @next/next/no-img-element */}
                        { watermarks.map( w => <p key={w.text} className={WATERMARK} style={{ left: w.left, top: w.top }}>{w.text}</p> ) }
                    </>

                ) }

            </div>

        </div>

    );

}
