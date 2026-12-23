import { DISCUSS, PASS } from "@/lib/phases/relevance/config";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { cn } from "@/lib/utils";

export type ScoreView = { score: number; relevance: number; roadmap_fit: number; clarity: number; advice: string; issues: string[] };

/** Figma `Card / PhaseScoreCard` (`2204:5856`): flat panel card with band-colored 1px border and real rubric scores. */
export function ScoreCard( { title, score, className }: { title?: string; score: ScoreView; className?: string } ) {

    const band = score.score >= PASS ? "pass" : score.score >= DISCUSS ? "discuss" : "rewrite";
    const border = band === "pass" ? "border-teal/55" : band === "discuss" ? "border-warning/55" : "border-destructive/55";
    const tone = band === "pass" ? "text-teal" : band === "discuss" ? "text-warning" : "text-destructive";
    const label = band === "pass" ? "承認できます" : band === "discuss" ? "相談して改善しましょう" : "内容を書き直しましょう";

    return (
        <div role="status" className={cn( "grid gap-1.5 border bg-panel px-4 py-3.5 text-xs", border, className )}>
            <p className={cn( "flex flex-wrap items-baseline gap-2.5", tone )}>
                { title && <span className="font-semibold text-white wrap-anywhere">{title}</span> }
                <span className="text-xl leading-none font-bold">{score.score}/100</span>
                <span className="text-[13px] font-semibold">{label}</span>
            </p>
            <p className="text-[11px] text-white/60">
                関連性 {score.relevance}/40・ロードマップとの整合 {score.roadmap_fit}/30・具体性 {score.clarity}/30（合格は{PASS}点以上）
            </p>
            { score.advice && <p className="whitespace-pre-wrap text-xs leading-relaxed text-white/85 wrap-anywhere">{stripTrailingPeriods( score.advice )}</p> }
            { score.issues.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-white/70">
                    { score.issues.map( ( issue, index ) => <li key={index} className="wrap-anywhere">{stripTrailingPeriods( issue )}</li> ) }
                </ul>
            ) }
        </div>
    );

}
