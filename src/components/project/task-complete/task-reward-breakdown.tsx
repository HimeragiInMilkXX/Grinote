import { cn } from "@/lib/utils";
import type { TaskRewardBreakdown } from "@/lib/rewards/breakdown";
import { VERIFICATION_LABELS } from "@/lib/journey/journal";
import { ENHANCEMENTS, ENHANCEMENT_BY_KEY } from "@/lib/inventory/catalog";

/** Largest effect bonus (every task XP effect active at once). */
const MAX_EFFECT_BONUS = ENHANCEMENTS.reduce( ( s, e ) => s + ( e.effect.kind === "task_xp_boost" ? e.effect.bonus : 0 ), 0 );

type Row = {
    key: string;
    label: string;
    detail: string;
    factor: number;
    /** 0..1: how close this bonus is to its maximum */
    fill: number;
    maxBonus: number;
    note?: string;
    /** Extra line under the row (the AI review's conclusion). */
    summary?: string;
};

const pct = ( n: number ) => `${ Math.round( n * 1000 ) / 10 }%`;
const x2 = ( n: number ) => n.toFixed( 2 );

function formatMinutes( minutes: number ) {

    if( minutes >= 60 ) {
        const h = Math.floor( minutes / 60 );
        const m = Math.round( minutes % 60 );
        return m ? `${h}時間${m}分` : `${h}時間`;
    }

    if( minutes >= 1 ) return `${ Math.round( minutes * 10 ) / 10 }分`;

    return `${ Math.round( minutes * 60 ) }秒`;

}

function buildRows( b: TaskRewardBreakdown ): Row[] {

    const c = b.config;
    const i = b.inputs;
    const f = b.factors;

    const hasTime = i.estimatedMinutes > 0 && i.actualMinutes > 0;
    const ratio = hasTime ? i.estimatedMinutes / i.actualMinutes : 0;

    const rows: Row[] = [
        {
            key: "time",
            label: "時間ボーナス",
            detail: hasTime
                ? `予定 ${ formatMinutes( i.estimatedMinutes ) } ÷ 実際 ${ formatMinutes( i.actualMinutes ) } = 比率 ${ x2( ratio ) }${ ratio > c.timeRatioCap ? ` → 上限 ${ c.timeRatioCap }` : "" }`
                : i.estimatedMinutes <= 0 ? "予定時間が未設定のため、時間ボーナスはありません" : "計測時間がないため、時間ボーナスはありません",
            factor: f.timeFactor,
            fill: hasTime ? Math.min( ratio, c.timeRatioCap ) / c.timeRatioCap : 0,
            maxBonus: c.timeBonusWeight * c.timeRatioCap,
            note: hasTime ? `1 + ${ c.timeBonusWeight } × ${ x2( Math.min( ratio, c.timeRatioCap ) ) }` : undefined,
        },
        {
            key: "project",
            label: "連続日数ボーナス",
            detail: `${ i.projectStreak }日連続（${ c.projectStreakDaysForMaxBonus }日で最大）`,
            factor: f.projectStreakFactor,
            fill: Math.min( i.projectStreak, c.projectStreakDaysForMaxBonus ) / c.projectStreakDaysForMaxBonus,
            maxBonus: c.projectStreakMaxBonus,
        },
        {
            key: "task",
            label: "連続タスクボーナス",
            detail: `今日この前に ${ i.taskStreak }件連続で完了（${ c.taskStreakTasksForMaxBonus }件で最大）`,
            factor: f.taskStreakFactor,
            fill: Math.min( i.taskStreak, c.taskStreakTasksForMaxBonus ) / c.taskStreakTasksForMaxBonus,
            maxBonus: c.taskStreakMaxBonus,
        },
        {
            key: "ai",
            label: "AI評価ボーナス",
            detail: i.ai.source === "ai" && i.ai.score !== null
                ? `AIレビュー スコア ${ i.ai.score } / ${ c.aiScoreMax }（${ VERIFICATION_LABELS[ i.ai.verification ?? "self_report" ] }・AIによる評価）`
                : i.ai.source === "skipped" ? "レポート未記入（AIスコア0・ボーナスなし）" : "AI分析なし（ボーナスなし）",
            summary: i.ai.source === "ai" ? i.ai.evidenceSummary : undefined,
            factor: f.aiFactor,
            fill: i.ai.source === "ai" && i.ai.score !== null ? Math.min( Math.max( i.ai.score, 0 ), c.aiScoreMax ) / c.aiScoreMax : 0,
            maxBonus: c.aiScoreMaxBonus,
        },
        {
            key: "character",
            label: "キャラ成長ボーナス",
            detail: `成長段階 ${ i.growthStage } / ${ i.maxStage }（獲得前の段階）`,
            factor: f.characterFactor,
            fill: Math.min( Math.max( i.growthStage, 0 ), i.maxStage ) / i.maxStage,
            maxBonus: c.growthStageMaxBonus,
        },
    ];

    // formula 1.1: enhancement effects (only shown when one was active)
    if( f.effectFactor !== undefined && f.effectFactor !== 1 ) {
        const used = i.effects ?? [];
        rows.push( {
            key: "effect",
            label: "強化アイテムの効果",
            detail: used.length
                ? used.map( e => `${ ENHANCEMENT_BY_KEY.get( e.key )?.name ?? e.key } +${ pct( e.bonus ) }（残り${ e.remainingAfter }タスク）` ).join( "、" )
                : "強化アイテムの効果",
            factor: f.effectFactor,
            fill: MAX_EFFECT_BONUS > 0 ? Math.min( 1, ( f.effectFactor - 1 ) / MAX_EFFECT_BONUS ) : 0,
            maxBonus: MAX_EFFECT_BONUS,
        } );
    }

    return rows;

}

/**
 * Figma `Card / RewardBreakdown`: how a task's XP was calculated, from the snapshot stored at completion (never recomputed).
 * One row per factor with its bar; the journey and the task complete dialog both show it.
 */
const TaskRewardBreakdownCard = ( { breakdown }: { breakdown: TaskRewardBreakdown } ) => {

    const rows = buildRows( breakdown );
    const base = breakdown.config.baseXp;
    const total = breakdown.awardedXp + ( breakdown.bonusXp ?? 0 );

    return (
        <section aria-label="報酬の内訳（XP計算）" className="flex w-full flex-col gap-3 rounded-[10px] border border-line p-4">

            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="text-base font-semibold text-white">報酬の内訳（XP計算）</h3>
                <p className="text-xs font-bold text-teal tabular-nums">基礎 {base} XP → 獲得 {total} XP</p>
            </div>

            <ul className="flex flex-col gap-2.5">
                { rows.map( row => {
                    const effect = row.key === "effect";
                    return (
                        <li key={row.key} className="flex flex-col gap-1.5 rounded-lg bg-panel px-3 py-2.5">
                            <div className="flex items-baseline justify-between gap-3">
                                <span className="text-sm font-semibold text-white">{ row.label }</span>
                                <span className={cn( "text-xs font-bold tabular-nums", effect ? "text-warning" : row.factor > 1 ? "text-teal" : "text-white/60" )}>×{ x2( row.factor ) }</span>
                            </div>
                            <p className="text-[11px] leading-snug text-white/65">
                                { row.detail }
                                { row.note && <span className="ml-1">（{ row.note }）</span> }
                                <span className="ml-1">最大 +{ pct( row.maxBonus ) }</span>
                            </p>
                            <div role="progressbar" aria-label={`${ row.label }（最大 +${ pct( row.maxBonus ) }）`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round( row.fill * 100 )} className="h-1.5 overflow-hidden rounded-full bg-dark">
                                <div className={cn( "h-full rounded-full", effect ? "bg-warning" : "bg-teal" )} style={{ width: `${ row.fill * 100 }%` }}/>
                            </div>
                            { row.summary && <p className="text-[11px] text-white/60 italic">「{ row.summary }」</p> }
                        </li>
                    );
                } ) }
            </ul>

            { ( breakdown.bonusXp ?? 0 ) > 0 && (
                <div className="flex items-center justify-between rounded-lg bg-panel px-3 py-2.5 text-sm">
                    <span className="font-semibold text-white">重複レシピのボーナス</span>
                    <span className="text-xs font-bold text-teal tabular-nums">+{ breakdown.bonusXp } XP</span>
                </div>
            ) }

            <p className="font-mono text-[11px] leading-relaxed break-words text-white/60">
                { base } × { rows.map( r => x2( r.factor ) ).join( " × " ) } = { breakdown.rawXp.toFixed( 2 ) } → { breakdown.awardedXp } XP
                { breakdown.after.level > breakdown.before.level && `　Lv.${ breakdown.before.level } → Lv.${ breakdown.after.level }` }
                　計算式 v{ breakdown.formulaVersion }
            </p>

        </section>
    );

};

export default TaskRewardBreakdownCard;
