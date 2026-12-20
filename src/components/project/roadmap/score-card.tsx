import { DISCUSS, PASS } from "@/lib/phases/relevance/config";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

export type ScoreView = { score: number; relevance: number; roadmap_fit: number; clarity: number; advice: string; issues: string[] };

export function ScoreCard({ title, score }: { title?: string; score: ScoreView }) {
    const band = score.score >= PASS ? "text-emerald-600" : score.score >= DISCUSS ? "text-amber-600" : "text-destructive";
    const label = score.score >= PASS ? "承認できます" : score.score >= DISCUSS ? "相談して改善しましょう" : "内容を書き直しましょう";
    return (
        <div className="grid gap-1 rounded-lg border bg-muted/40 p-3 text-sm" role="status">
            <p className="flex flex-wrap items-baseline gap-2">
                {title && <span className="font-medium wrap-anywhere">{title}</span>}
                <span className={`text-lg font-semibold ${band}`}>{score.score}<span className="text-xs">/100</span></span>
                <span className={`text-xs ${band}`}>{label}</span>
            </p>
            <p className="text-xs text-muted-foreground">関連性 {score.relevance}/40・ロードマップとの整合 {score.roadmap_fit}/30・具体性 {score.clarity}/30（合格は{PASS}点以上）</p>
            {score.advice && <p className="whitespace-pre-wrap wrap-anywhere">{stripTrailingPeriods(score.advice)}</p>}
            {score.issues.length > 0 && <ul className="list-disc pl-5 text-muted-foreground">{score.issues.map((issue, index) => <li key={index} className="wrap-anywhere">{stripTrailingPeriods(issue)}</li>)}</ul>}
        </div>
    );
}
