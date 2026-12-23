import TaskRewardBreakdownCard from "@/components/project/task-complete/task-reward-breakdown";
import type { JourneyEntryView } from "@/app/project/[projectId]/(ready)/journey/serverActions";
import { isEmptyReportJournal, settledClarifications } from "@/lib/journey/journal";
import { REFLECTION_QUESTIONS } from "@/lib/journey/reflection";
import { MessageCircleQuestion } from "lucide-react";
import JourneyEvidence from "./journey-evidence";
import JourneyMiniTools from "./journey-mini-tools";
import { COUNTER_TOPIC } from "@/lib/mini-tools/counter-question";
import type { ReactNode } from "react";
import { formatDateTime } from "./format";
import JourneyAnalysisView from "./journey-analysis-view";
import TimerSummaryView from "@/components/project/timer/timer-summary";
import { TaskLootCard } from "@/components/inventory/task-loot-card";
import { Zap } from "lucide-react";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

/** One block of the `タスク詳細` page: the same look for every block, however many an entry has. */
function Block( { title, children }: { title: string; children: ReactNode } ) {

    return (
        <section className="flex flex-col gap-2 rounded-lg bg-field/15 px-4 py-3 text-left">
            <h3 className="text-[clamp(.95rem,1.05vw,1.25rem)] font-medium">{ title }</h3>
            { children }
        </section>
    );

}

/** Page 2 of the journey's right panel (Figma `Journey / TaskDetails`): everything about one completed task, rendered on the server. */
export default function JourneyEntryDetail( { entry, projectId, phaseTitle }: { entry: JourneyEntryView; projectId: string; phaseTitle?: string } ) {

    const { journal, breakdown } = entry;
    const analysis = journal?.analysis ?? null;
    // the app's own counter question is shown in the ミニツール line, not among the AI's questions
    const clarifications = journal ? settledClarifications( journal.clarifications ).filter( c => c.topic !== COUNTER_TOPIC ) : [];
    const levelUp = !!breakdown && breakdown.after.level > breakdown.before.level;

    return (

        <div className="flex flex-col gap-3 pb-4">

            <header className="flex flex-col gap-1 text-left">
                <p className="flex flex-wrap items-center gap-x-3 text-xs text-teal tabular-nums">
                    <span>{ formatDateTime( entry.completedAt ) }</span>
                    <span className="font-semibold">+{ entry.xp } XP</span>
                    { phaseTitle && <span className="text-white/60">フェーズ：{ phaseTitle }</span> }
                </p>
                <h2 className="flex flex-wrap items-center gap-2 text-[clamp(1.25rem,1.5vw,1.9rem)] leading-tight font-medium wrap-anywhere">
                    { entry.taskName }
                    { entry.spontaneous && <span className="inline-flex items-center gap-0.5 rounded-full bg-highlight px-1.5 py-px text-[0.65rem] font-bold text-deep"><Zap className="size-3"/>単発</span> }
                </h2>
                { breakdown && levelUp && <p className="text-xs font-semibold text-teal">Lv.{ breakdown.before.level } → Lv.{ breakdown.after.level }</p> }
            </header>

            { entry.taskDescription && (
                <Block title="タスクの説明">
                    <p className="text-sm whitespace-pre-wrap text-white/80 wrap-anywhere">{ stripTrailingPeriods( entry.taskDescription ) }</p>
                </Block>
            ) }

            <Block title="作業の記録">
                <TimerSummaryView summary={ entry.timer } showPauseReasons/>
            </Block>

            <JourneyMiniTools usage={entry.miniTools} clarifications={ journal?.clarifications ?? [] } blockClassName="rounded-lg bg-field/15 px-4 py-3 text-left"/>

            <Block title="振り返り">
                { journal ? (
                    <dl className="flex flex-col gap-3">
                        { REFLECTION_QUESTIONS.map( q => (
                            <div key={q.key}>
                                <dt className="text-xs font-medium text-white/60">{ q.label }</dt>
                                <dd className="text-sm whitespace-pre-wrap wrap-anywhere">{ stripTrailingPeriods( journal.reflection[ q.key ] ) || "—" }</dd>
                            </div>
                        ) ) }
                    </dl>
                ) : <p className="text-sm text-white/70"> 振り返りなし（ジャーニー機能より前の記録です） </p> }
            </Block>

            { clarifications.length > 0 && (
                <Block title="AIからの質問">
                    <ul className="flex flex-col gap-2">
                        { clarifications.map( ( c, i ) => (
                            <li key={i} className="text-sm">
                                <p className="flex items-start gap-1.5 text-white/60"><MessageCircleQuestion className="mt-0.5 size-3.5 shrink-0"/>{ stripTrailingPeriods( c.question ) }</p>
                                <p className="pl-5 whitespace-pre-wrap wrap-anywhere">{ c.skipped ? "（これ以上書けない）" : stripTrailingPeriods( c.answer ) }</p>
                            </li>
                        ) ) }
                    </ul>
                </Block>
            ) }

            <Block title="証拠">
                <JourneyEvidence projectId={projectId} recordId={entry.recordId} items={entry.evidence} reports={analysis?.evidence}/>
            </Block>

            <Block title="AIの分析">
                { analysis
                    ? <JourneyAnalysisView analysis={analysis}/>
                    : <p className="text-sm text-white/70"> { !journal ? "AI分析なし" : isEmptyReportJournal( journal ) ? "レポート未記入で提出したため、AIの分析はありません（AIスコア0）。" : "AIの分析ができなかったため、AI評価なしで記録しました。" } </p> }
            </Block>

            { entry.loot && (
                <Block title="獲得したアイテム">
                    <TaskLootCard loot={entry.loot} compact/>
                </Block>
            ) }

            <Block title="獲得XP・キャラクターの成長">
                { breakdown
                    ? <TaskRewardBreakdownCard breakdown={breakdown}/>
                    : <p className="text-sm text-white/70"> この記録は旧方式で計算されました（固定 { entry.xp } XP）。 </p> }
            </Block>

        </div>

    );

}
