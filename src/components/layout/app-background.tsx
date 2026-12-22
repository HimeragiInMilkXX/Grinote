import { cn } from "@/lib/utils";

type Props = {
    /** `Standard` = three trapezia + GRINOTE / SYSTEM watermarks; `TwoToneSplit` = minimal loading screens. */
    variant?: "Standard" | "TwoToneSplit";
    className?: string;
};

const WATERMARK = "absolute -translate-x-1/2 -translate-y-1/2 -rotate-[77.58deg] text-[11.25cqw] leading-none font-black whitespace-nowrap text-white/14 select-none";

/**
 * Figma `Background / ThreeTrapezium` (1920×1080). Fills its positioned parent behind the content.
 * The artwork keeps its 16:9 shape and is anchored to the right, so narrower viewports crop it from the left.
 */
export default function AppBackground( { variant = "Standard", className }: Props ) {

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
                        <img src="/shell/background/trapezium-mid.svg" alt="" className="absolute inset-y-0 right-0 h-full max-w-none" style={{ left: "34.84%", width: "65.16%" }}/>
                        <img src="/shell/background/trapezium-right.svg" alt="" className="absolute inset-y-0 right-0 h-full max-w-none" style={{ left: "48.8%", width: "51.2%" }}/>
                        {/* eslint-enable @next/next/no-img-element */}
                        <p className={WATERMARK} style={{ left: "19.7%", top: "55.6%" }}>GRINOTE GRINOTE</p>
                        <p className={WATERMARK} style={{ left: "36.3%", top: "38.2%" }}>SYSTEM SYSTEM</p>
                    </>

                ) }

            </div>

        </div>

    );

}
