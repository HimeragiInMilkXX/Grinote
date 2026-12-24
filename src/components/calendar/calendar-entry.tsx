import type { CalendarEntry } from "@/lib/calendar/week";
import { phaseHref } from "@/lib/phases/roadmap";
import { contrastTextForHex, projectColorHex } from "@/lib/projects/colors";
import { cn } from "@/lib/utils";
import { Check, Flag } from "lucide-react";
import Link from "next/link";

type Props = {
    entry: CalendarEntry;
    /** the day is before today */
    isPast: boolean;
    /** unfinished scheduled tasks of the project on this day */
    pendingCount?: number;
};

function describe( entry: CalendarEntry, isPast: boolean, pendingCount: number ) {

    const parts = [ entry.name ];

    if( entry.kind === "extra" ) parts.push( "予定外の日に作業済み" );
    else if( entry.worked ) parts.push( "作業済み" );
    else if( entry.kind === "scheduled" ) parts.push( isPast ? "未実施" : "予定" );

    if( entry.isGoalDay ) parts.push( "目標達成日" );
    if( pendingCount > 0 ) parts.push( `予定のタスク${pendingCount}件` );

    return parts.join( " ・ " );

}

/** One project block of a day cell; opens the project's goal tree to pick and start a task. */
const CalendarEntryBlock = ( { entry, isPast, pendingCount = 0 }: Props ) => {

    const hex = projectColorHex( entry.color );
    const missed = entry.kind === "scheduled" && isPast && !entry.worked;
    const label = describe( entry, isPast, pendingCount );
    const blockStyle = entry.kind === "scheduled"
        ? { backgroundColor: hex, color: contrastTextForHex( hex ) }
        : { borderColor: hex, backgroundColor: `${hex}26`, color: "#ffffff" };

    return (

        <Link
            href={phaseHref(entry.projectId, "tree", entry.phaseId)}
            draggable={false}
            title={label}
            aria-label={`${label}（ゴールツリーを開く）`}
            style={blockStyle}
            className={cn(
                "group relative z-10 flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[clamp(0.6875rem,0.73vw,0.875rem)] font-medium leading-5 transition-opacity outline-none hover:opacity-90",
                "focus-visible:ring-3 focus-visible:ring-ring/60",
                entry.kind !== "scheduled" && "border",
                entry.kind === "extra" && "border-dashed",
                missed && "opacity-45 hover:opacity-80",
            )}
        >
            <span className="min-w-0 flex-1 truncate">{ entry.name }</span>
            { pendingCount > 0 && <span aria-hidden className="shrink-0 rounded-full bg-background/90 px-1.5 text-[0.65rem] leading-4 text-foreground tabular-nums">{ pendingCount }</span> }
            { entry.worked && <Check aria-hidden size={14} strokeWidth={3} className="shrink-0"/> }
            { entry.isGoalDay && <Flag aria-hidden size={13} className="shrink-0"/> }
        </Link>

    );

};

export default CalendarEntryBlock;
