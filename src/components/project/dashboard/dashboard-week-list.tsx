"use client";

import { getWeekProgress } from "@/app/project/[projectId]/(ready)/dashboard/serverActions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { dayLabel, formatEstimate } from "@/lib/next-action/labels";
import { WEEKDAYS } from "@/lib/projects/work-days";
import type { WeekDayProgress } from "@/lib/projects/week-progress";
import { addDaysToKey, isoWeekdayOfKey } from "@/lib/rewards/streaks";
import type { ScheduleEntry } from "@/lib/schedule/types";
import { cn } from "@/lib/utils";
import { ChevronRight, Repeat, Zap } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

type Props = {
    projectId: string;
    /** Tokyo day keys */
    todayKey: string;
    startDayKey: string;
    /** ISO weekdays, 1 = Mon */
    workDays: number[];
    initialDays: WeekDayProgress[];
    /** unfinished scheduled sessions per day key */
    pendingByDay: Record<string, number>;
    /** today's schedule entries (pending and done) for the pop-up */
    todayEntries: ScheduleEntry[];
    /** a task is running or its report is pending: nothing can be started */
    blocked: boolean;
    canStartSpontaneous: boolean;
};

const mondayOf = ( key: string ) => addDaysToKey( key, -( isoWeekdayOfKey( key ) - 1 ) );
const weeksBetween = ( fromMonday: string, toMonday: string ) => Math.round( ( Date.parse( toMonday ) - Date.parse( fromMonday ) ) / ( 7 * 86400000 ) );

const BLOCKED_REASON = "作業中のタスクまたは未提出のレポートがあります";

/** Figma `List / DaysOfWeek` + `Navigation / WeekPicker`: the seven days of a week with their numbers, and the week stepper. */
export default function DashboardWeekList( { projectId, todayKey, startDayKey, workDays, initialDays, pendingByDay, todayEntries, blocked, canStartSpontaneous }: Props ) {

    const todayMonday = mondayOf( todayKey );
    const startMonday = mondayOf( startDayKey );
    const currentWeek = weeksBetween( startMonday, todayMonday ) + 1;

    const [ week, setWeek ] = useState( currentWeek );
    const [ days, setDays ] = useState( initialDays );
    const [ loading, startTransition ] = useTransition();

    function switchWeek( by: number ) {

        // never before the first week, never more than one week ahead (as before)
        const next = week + by;
        if( next <= 0 || next > currentWeek + 1 || loading ) return;

        setWeek( next );
        startTransition( async () => {
            try { setDays( await getWeekProgress( projectId, addDaysToKey( startMonday, ( next - 1 ) * 7 ) ) ); } catch { /* keep the previous numbers */ }
        } );

    }

    return (

        <div className="flex w-full flex-col items-stretch">

            <ol aria-label="週の進捗" className={cn( "flex flex-col gap-[clamp(.5rem,1.85dvh,1.25rem)] transition-opacity", loading && "opacity-60" )}>

                { days.map( day => {

                    const weekday = WEEKDAYS[ isoWeekdayOfKey( day.dayKey ) - 1 ];
                    const isToday = day.dayKey === todayKey;
                    const isFuture = day.dayKey > todayKey;
                    const started = day.dayKey >= startDayKey;
                    const workDay = workDays.includes( weekday.value );
                    const pending = pendingByDay[ day.dayKey ] ?? 0;
                    const noWork = isToday ? day.tasks === 0 : !isFuture && started && day.tasks === 0;

                    const right = (
                        <span className="flex items-center gap-1 text-[clamp(.7rem,.83vw,1rem)] font-light tracking-[0.12em] whitespace-nowrap">
                            { pending > 0 && <span className="text-teal" title="まだ終わっていない予定">予定 残り{pending}<span className="px-1 text-white/60">・</span></span> }
                            { isToday && workDay && day.tasks === 0 && <span className="font-medium text-[#ff9292]">未開始<span className="px-1 font-light text-white">・</span></span> }
                            { ( !isFuture && started ) && (
                                <span>
                                    <span className={cn( noWork && workDay && !isToday && "text-[#ff9292]" )}>{ day.tasks }タスク</span>
                                    { day.overall !== null && `・全体${day.overall}%` }
                                </span>
                            ) }
                        </span>
                    );

                    const rowClass = cn(
                        "flex min-h-[clamp(2.75rem,5.65dvh,3.8rem)] w-full items-center justify-between rounded-none bg-field/30 px-[clamp(.75rem,1.25vw,1.5rem)] text-left text-white outline-none",
                        !workDay && "opacity-38",
                        isToday && "border-2 border-teal bg-field/95",
                    );

                    const label = (
                        <span className="text-[clamp(1rem,1.25vw,1.5rem)] font-light tracking-[0.12em]">{ weekday.label }{ isToday ? "（今日）" : "" }</span>
                    );

                    return (

                        <li key={day.dayKey} aria-current={ isToday ? "date" : undefined }>

                            { isToday ? (

                                blocked ? (

                                    <div aria-disabled title={BLOCKED_REASON} className={cn( rowClass, "cursor-not-allowed" )}>{label}{right}</div>

                                ) : (

                                    <Popover>
                                        <PopoverTrigger className={cn( rowClass, "cursor-pointer focus-visible:ring-3 focus-visible:ring-ring/50" )} aria-label="今日の予定を開く">
                                            {label}{right}
                                        </PopoverTrigger>
                                        <PopoverContent side="left" align="center" sideOffset={12} className="w-[22rem] gap-3 p-4">
                                            <TodayPlan projectId={projectId} todayKey={todayKey} entries={todayEntries} canStartSpontaneous={canStartSpontaneous}/>
                                        </PopoverContent>
                                    </Popover>

                                )

                            ) : (

                                <div className={rowClass}>{label}{right}</div>

                            ) }

                        </li>

                    );

                } ) }

            </ol>

            <div className="mt-[clamp(.75rem,2.6dvh,1.75rem)] flex items-center justify-between select-none">

                <button type="button" onClick={() => switchWeek( -1 )} disabled={ week - 1 <= 0 } className="cursor-pointer text-[clamp(.7rem,.83vw,1rem)] font-medium text-white/55 outline-none hover:text-white focus-visible:text-white disabled:pointer-events-none disabled:opacity-40">
                    {`< 前の週`}
                </button>

                <h3 className="text-[clamp(1rem,1.25vw,1.5rem)] font-extrabold tracking-[0.12em] text-white"> 第{week}週目 </h3>

                <button type="button" onClick={() => switchWeek( 1 )} disabled={ week + 1 > currentWeek + 1 } className="cursor-pointer text-[clamp(.7rem,.83vw,1rem)] font-medium text-white/55 outline-none hover:text-white focus-visible:text-white disabled:pointer-events-none disabled:opacity-40">
                    {`次の週 >`}
                </button>

            </div>

        </div>

    );

}

/** Figma `Container / 今日の予定・スケジュール`, with the 単発タスク entry of the former 予定 card. */
function TodayPlan( { projectId, todayKey, entries, canStartSpontaneous }: { projectId: string; todayKey: string; entries: ScheduleEntry[]; canStartSpontaneous: boolean } ) {

    return (

        <>

            <p className="text-lg font-medium">今日の予定・スケジュール</p>

            { entries.length === 0
                ? <p className="text-xs text-muted-foreground"> 今日の予定はありません。スケジュールでタスクを日に割り当てましょう。 </p>
                : (
                    <ul className="flex max-h-72 flex-col gap-3 overflow-y-auto">
                        { entries.map( e => {

                            const done = e.state === "done";

                            return (
                                <li key={e.id} className="flex items-center justify-between gap-2">
                                    <span className="flex min-w-0 items-center gap-1.5">
                                        { e.isLoop && <Repeat className="size-3.5 shrink-0 text-muted-foreground" aria-label="繰り返し"/> }
                                        <span className={cn( "truncate text-base text-white/55", done && "line-through" )}>{ e.name }</span>
                                        <span className="shrink-0 text-[0.7rem] text-white/40">{ formatEstimate( e.estimateMinutes ) ?? "" }</span>
                                    </span>
                                    { done
                                        ? <span className="flex h-[19px] w-[77px] shrink-0 items-center justify-center bg-selected text-[10px] opacity-31">スタート</span>
                                        : e.startable
                                            ? (
                                                <Link href={`/project/${projectId}/onair?nodeId=${e.nodeId}`} className="flex h-[19px] w-[77px] shrink-0 items-center justify-center gap-1.5 bg-selected text-[10px] text-white outline-none hover:bg-selected/70 focus-visible:ring-3 focus-visible:ring-ring/50">
                                                    スタート<ChevronRight className="size-2.5"/>
                                                </Link>
                                            )
                                            : <span className="text-[0.65rem] text-white/40">サブタスク待ち</span> }
                                </li>
                            );

                        } ) }
                    </ul>
                ) }

            { canStartSpontaneous && (
                <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                    <p className="text-xs text-muted-foreground"> まだ時間があるなら、ツリーにないタスクを今すぐ始められます。 </p>
                    <Link href={`/project/${projectId}/spontaneous`} className="inline-flex h-8 items-center gap-1.5 self-start rounded-lg bg-selected px-3 text-sm text-white outline-none hover:bg-selected/70 focus-visible:ring-3 focus-visible:ring-ring/50">
                        <Zap className="size-3.5"/> 単発タスクを始める
                    </Link>
                </div>
            ) }

            <p className="sr-only">{ dayLabel( todayKey, todayKey ) }</p>

        </>

    );

}
