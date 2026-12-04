import { Card, CardContent } from "@/components/ui/card";
import type { JourneyStats } from "@/lib/journey/history";
import { CalendarDays, CheckCircle2, Clock, Coffee, Flame, Hourglass, Medal, Target } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import type { ReactNode } from "react";
import { formatDate, formatMinutes } from "./format";

function Stat( { icon, label, value }: { icon: ReactNode; label: string; value: string } ) {

    return (
        <div className="flex flex-col gap-1 rounded-2xl bg-muted/60 px-4 py-3">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">{ icon }{ label }</span>
            <span className="text-xl font-semibold tabular-nums">{ value }</span>
        </div>
    );

}

const JourneyStatsCard = ( { stats, timeBonus }: { stats: JourneyStats; timeBonus?: { value: number; per: number } | null } ) => {

    return (
        <Card>
            <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat icon={<Clock className="size-3.5"/>} label="総集中時間" value={ formatMinutes( stats.totalWorkMs / 60000, "0分" ) }/>
                <Stat icon={<Target className="size-3.5"/>} label="集中セッション" value={`${ stats.totalSessions }回`}/>
                <Stat icon={<Coffee className="size-3.5"/>} label="総休憩時間" value={ formatMinutes( stats.totalBreakMs / 60000, "0分" ) }/>
                <Stat icon={<CheckCircle2 className="size-3.5"/>} label="完了タスク" value={`${ stats.completedTasks }件`}/>
                <Stat icon={<Flame className="size-3.5"/>} label="現在の連続" value={`${ stats.currentStreak }日`}/>
                <Stat icon={<Medal className="size-3.5"/>} label="最高連続" value={`${ stats.longestStreak }日`}/>
                <Stat icon={<CalendarDays className="size-3.5"/>} label="開始日" value={ formatDate( stats.startedAt ) }/>
                { timeBonus && (
                    <div className="col-span-2 flex flex-col gap-1.5 rounded-2xl bg-muted/60 px-4 py-3 sm:col-span-4">
                        <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1.5"><Hourglass className="size-3.5"/> 時間ボーナスの貯まり（{ timeBonus.per }貯まるとレシピか発見を1つ選べる）</span>
                            <span className="font-semibold tabular-nums text-foreground">{ timeBonus.value.toFixed( 2 ) } / { timeBonus.per }</span>
                        </span>
                        <Progress value={ Math.min( 100, ( timeBonus.value / timeBonus.per ) * 100 ) } aria-label="時間ボーナスの貯まり"/>
                        <span className="text-[11px] text-muted-foreground">予定より早く終えたタスクほど多く貯まります（時間ボーナス倍率 − 1）。</span>
                    </div>
                ) }
            </CardContent>
        </Card>
    );

};

export default JourneyStatsCard;
