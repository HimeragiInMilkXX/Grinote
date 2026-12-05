import { Button } from "@/components/ui/button";
import { formatEstimate } from "@/lib/next-action/labels";
import type { ScheduleEntry } from "@/lib/schedule/types";
import { CalendarDays, Play, Repeat } from "lucide-react";
import Link from "next/link";

/**
 * task_complete: what is still scheduled for today (MVP 8.6). Overdue entries of past days are
 * not listed here; they wait for the carry-over dialog on the dashboard / schedule page.
 */
export default function RemainingSchedule( { projectId, entries, overdueCount, busyReason }: {
    projectId: string;
    /** today's open entries */
    entries: ScheduleEntry[];
    /** past unfinished entries (only a hint) */
    overdueCount: number;
    /** why スタート is disabled (an open task / report), null = startable */
    busyReason: string | null;
} ) {

    return (
        <div className="flex flex-col gap-2 rounded-2xl border bg-card p-3">

            <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <CalendarDays className="size-4 text-primary"/> 今日の残りの予定 { entries.length > 0 && `（${entries.length}件）` }
                </p>
                <Button size="xs" variant="outline" nativeButton={false} render={ <Link href={`/project/${projectId}/schedule`}/> }>
                    スケジュールを開く
                </Button>
            </div>

            { entries.length === 0
                ? <p className="text-xs text-muted-foreground"> 今日の予定はすべて終わりました。 </p>
                : (
                    <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto">
                        { entries.map( e => (
                            <li key={e.id} className="flex items-center gap-2 rounded-lg border px-2 py-1">
                                { e.isLoop && <Repeat className="size-3 shrink-0 text-muted-foreground" aria-label="繰り返し"/> }
                                <span className="flex min-w-0 flex-1 flex-col">
                                    { e.path.length > 0 && <span className="truncate text-[0.65rem] text-muted-foreground">{ e.path.join( " › " ) }</span> }
                                    <span className="truncate text-sm">{ e.name }</span>
                                </span>
                                <span className="shrink-0 text-[0.7rem] text-muted-foreground"> { formatEstimate( e.estimateMinutes ) ?? "" } </span>
                                { e.startable
                                    ? ( busyReason
                                        ? <Button size="xs" disabled title={busyReason}><Play/> スタート</Button>
                                        : <Button size="xs" nativeButton={false} render={ <Link href={`/project/${projectId}/onair?nodeId=${e.nodeId}`}/> }><Play/> スタート</Button> )
                                    : <span className="shrink-0 text-[0.7rem] text-amber-700">サブタスク待ち</span>
                                }
                            </li>
                        ) ) }
                    </ul>
                ) }

            { overdueCount > 0 && (
                <p className="text-xs text-amber-700"> 過ぎた日に終わっていない予定が{ overdueCount }件あります。スケジュールで今日へ移すか外してください。 </p>
            ) }

        </div>
    );

}
