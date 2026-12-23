import { counterPurposeOf } from "@/lib/mini-tools/counter-question";
import { hasMiniToolsUsage, type MiniToolsUsage } from "@/lib/mini-tools/schema";
import type { ClarificationEntry } from "@/lib/journey/prompt";
import { Calculator, Hash, Timer } from "lucide-react";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

/**
 * 「ミニツール」 line of a journey entry (MVP 8.9): the counter value with what the user said it
 * counted, the calculator use and the mini-timer runs. Renders nothing when no tool was used.
 */
export default function JourneyMiniTools( { usage, clarifications, blockClassName = "flex flex-col gap-2" }: { usage: MiniToolsUsage | null; clarifications: readonly ClarificationEntry[]; blockClassName?: string } ) {

    if( !hasMiniToolsUsage( usage ) ) return null;

    const purpose = counterPurposeOf( clarifications );

    return (
        <section className={`flex flex-col gap-2 ${blockClassName}`}>
            <h3 className="text-[clamp(.95rem,1.05vw,1.25rem)] font-medium">ミニツール</h3>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                { usage.counter > 0 && (
                    <li className="inline-flex items-center gap-1.5">
                        <Hash className="size-3.5 text-muted-foreground"/>
                        カウンター { usage.counter.toLocaleString( "ja-JP" ) }{ purpose ? <span className="whitespace-pre-wrap text-muted-foreground">（目的: { stripTrailingPeriods( purpose ) }）</span> : null }
                    </li>
                ) }
                { ( usage.calculator.opens > 0 || usage.calculator.calculations > 0 ) && (
                    <li className="inline-flex items-center gap-1.5">
                        <Calculator className="size-3.5 text-muted-foreground"/>
                        { usage.calculator.calculations > 0 ? `電卓 ${ usage.calculator.calculations }回計算` : `電卓 ${ usage.calculator.opens }回開いた` }
                    </li>
                ) }
                { usage.timerRuns.length > 0 && (
                    <li className="inline-flex items-center gap-1.5">
                        <Timer className="size-3.5 text-muted-foreground"/>
                        タイマー { usage.timerRuns.length }回
                    </li>
                ) }
            </ul>
        </section>
    );

}
