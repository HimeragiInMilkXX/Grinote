import type { TableTaskRow } from "@/types/flow";
import { Zap } from "lucide-react";
import { taskMinutes } from "@/lib/timer/suggest";
import { formatMinutes } from "@/components/project/journey/format";
import { CalendarCheck, Clock, Repeat, Target } from "lucide-react";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

/** What the panel shows (a tree task, or the snapshot of a 単発タスク). */
type DetailTask = Pick<TableTaskRow, "task_name" | "description" | "time_limit"> & Partial<Pick<TableTaskRow, "isLoop" | "repetitions_required" | "repetitions_completed">>;

interface Props {
    task: DetailTask;
    /** a 単発タスク (not in the tree): badge, no schedule / repetition boxes */
    spontaneous?: boolean;
    /** name of the task this one belongs to (its parent), if any */
    parentName?: string | null;
    /** unfinished schedule entries of this task today */
    todayPlanned: number;
}

/** What the user is working on right now (on-air page). */
const OnAirTaskDetail = ( { task, spontaneous = false, parentName, todayPlanned }: Props ) => {

    const goalMinutes = taskMinutes( task.time_limit );
    const required = Math.max( 1, Number( task.repetitions_required ) || 1 );
    const done = Math.min( required, Number( task.repetitions_completed ) || 0 );

    return (
        <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4" aria-label="現在のタスク">
            <div className="flex flex-col gap-1">
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    現在のタスク{ parentName ? `（${parentName}）` : "" }
                    { spontaneous && <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-px text-[0.65rem] font-bold text-amber-950"><Zap className="size-3"/>単発</span> }
                </p>
                <h1 className="text-xl font-semibold break-words">{ task.task_name }</h1>
            </div>

            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                { stripTrailingPeriods( task.description?.trim() ) || "説明はありません。" }
            </p>

            <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-2">
                    <Clock className="size-4 shrink-0 text-muted-foreground"/>
                    <div>
                        <dt className="text-xs text-muted-foreground">目標時間（1回）</dt>
                        <dd>{ goalMinutes > 0 ? formatMinutes( goalMinutes, "0分" ) : "未設定" }</dd>
                    </div>
                </div>
                <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-2">
                    { spontaneous ? <Zap className="size-4 shrink-0 text-muted-foreground"/> : task.isLoop ? <Repeat className="size-4 shrink-0 text-muted-foreground"/> : <Target className="size-4 shrink-0 text-muted-foreground"/> }
                    <div>
                        <dt className="text-xs text-muted-foreground">{ task.isLoop && !spontaneous ? "繰り返しタスク" : "タスクの種類" }</dt>
                        <dd>{ spontaneous ? "単発タスク（ツリー外）" : task.isLoop ? `${done} / ${required} 回完了（今回 ${done + 1} 回目）` : "1回で完了" }</dd>
                    </div>
                </div>
                <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-2">
                    <CalendarCheck className="size-4 shrink-0 text-muted-foreground"/>
                    <div>
                        <dt className="text-xs text-muted-foreground">今日の予定</dt>
                        <dd>{ spontaneous ? "予定の外（今日の予定は完了済み）" : todayPlanned > 0 ? `${todayPlanned}件 予定あり` : "予定なし" }</dd>
                    </div>
                </div>
            </dl>
        </section>
    );

};

export default OnAirTaskDetail;
