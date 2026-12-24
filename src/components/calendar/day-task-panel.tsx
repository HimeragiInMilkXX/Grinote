import type { DayPanel } from "@/lib/calendar/day-panel";
import { PLAN_KIND_LABELS } from "@/lib/next-action/config";
import { dayLabel, ROLE_LABELS } from "@/lib/next-action/labels";
import { phaseHref, type PhaseOption } from "@/lib/phases/roadmap";
import { projectColorHex } from "@/lib/projects/colors";
import { cn } from "@/lib/utils";
import { Check, Repeat, Sparkles } from "lucide-react";
import Link from "next/link";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

type Props = {
    panel: DayPanel;
    todayKey: string;
    phase: PhaseOption | null;
};

/**
 * The body of the day sheet (Figma `Sheet / DayDetailPanel`): every project with that day's unfinished scheduled tasks
 * (tree order), its next scheduled day, and its next action. Rows open the project's schedule.
 */
const DayTaskPanel = ( { panel, todayKey, phase }: Props ) => {

    return (
        <section className="flex flex-col gap-3.5" aria-label={`${dayLabel( panel.key, todayKey )}の予定`} aria-live="polite">

            <ul className="flex flex-col gap-3">
                { panel.rows.map( row => {

                    const hex = projectColorHex( row.color );

                    return (
                        <li key={row.projectId} className="flex flex-col gap-2 border border-l-4 border-white/10 bg-panel px-3.5 py-3" style={{ borderLeftColor: hex }}>

                            <Link href={phase && phase.status !== "active" ? phaseHref(row.projectId, "tree", phase.id) : `/project/${row.projectId}/schedule`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold hover:underline">
                                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: hex }}/>
                                <span className="min-w-0 truncate">{ stripTrailingPeriods( row.name ) }</span>
                                { !phase && (row.pastGoal
                                    ? <span className="shrink-0 text-xs font-normal text-white/60">目標日を過ぎました</span>
                                    : !row.isWorkDay && <span className="shrink-0 text-xs font-normal text-white/60">作業日ではありません</span>) }
                                { row.doneCount > 0 && <span className="ml-auto flex shrink-0 items-center gap-0.5 text-xs font-normal text-teal"><Check className="size-3"/> { row.doneCount }件完了</span> }
                            </Link>

                            { row.tasks.length > 0 ? (
                                <ul className="flex flex-col gap-1 pl-4 text-sm">
                                    { row.tasks.map( t => (
                                        <li key={t.id} className="flex items-center gap-1.5">
                                            { t.isLoop ? <Repeat className="size-3.5 shrink-0 text-white/60" aria-label="繰り返し"/> : <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-white/60"/> }
                                            <span className="min-w-0 truncate font-semibold">{ stripTrailingPeriods( t.name ) }</span>
                                            { t.dayKey !== panel.key && <span className="shrink-0 rounded-sm bg-warning/20 px-1.5 text-xs text-warning"> 持ち越し（{ dayLabel( t.dayKey, todayKey ) }） </span> }
                                        </li>
                                    ) ) }
                                </ul>
                            ) : (
                                <p className="pl-4 text-sm text-white/60">
                                    { row.doneCount > 0 ? "この日の予定はすべて終わりました" : "この日の予定はありません" }
                                </p>
                            ) }

                            { row.next && (
                                <p className="truncate pl-4 text-xs text-white/60">
                                    次の予定：{ dayLabel( row.next.key, todayKey ) } ・ { row.next.tasks.map( t => t.name ).join( "、" ) }
                                </p>
                            ) }

                            { row.plan && (
                                <div className="flex flex-col gap-0.5 border-t border-white/10 pt-1.5 pl-4 text-xs">
                                    <span className="flex items-center gap-1 text-white/60">
                                        <Sparkles className="size-3 text-teal"/> 次のアクション：{ PLAN_KIND_LABELS[ row.plan.kind ] }
                                        { row.plan.carriedOver && <span className="ml-1 rounded-sm bg-warning/20 px-1 text-warning">持ち越し（{ dayLabel( row.plan.scheduledFor, todayKey ) }）</span> }
                                    </span>
                                    { row.plan.items.map( item => (
                                        <span key={item.role} className={cn( "flex items-center gap-1", item.done && "text-white/60 line-through" )}>
                                            { item.done ? <Check className="size-3 text-teal"/> : <span className="text-[0.65rem] text-white/60">{ ROLE_LABELS[ item.role ] }</span> }
                                            <span className="truncate">{ stripTrailingPeriods( item.name ) }</span>
                                        </span>
                                    ) ) }
                                </div>
                            ) }

                            { !row.plan && row.planLaterKey && (
                                <p className="pl-4 text-xs text-white/60"><Sparkles className="mr-1 inline size-3 text-teal"/>次のアクション：{ dayLabel( row.planLaterKey, todayKey ) }</p>
                            ) }

                        </li>
                    );

                } ) }
            </ul>

        </section>
    );

};

export default DayTaskPanel;
