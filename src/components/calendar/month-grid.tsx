import type { CalendarWeek } from "@/lib/calendar/week";
import { WEEKDAYS } from "@/lib/projects/work-days";
import { cn } from "@/lib/utils";
import CalendarEntryBlock from "./calendar-entry";

const dayNumber = ( key: string ) => Number( key.slice( 8, 10 ) );
const monthNumber = ( key: string ) => Number( key.slice( 5, 7 ) );

/** blocks shown in one cell before "+N" */
const MAX_VISIBLE = 3;

const GAP = "gap-[clamp(0.375rem,0.67vw,0.8rem)]";

type Props = {
    weeks: CalendarWeek[];
    /** "YYYY-MM": days of other months are dimmed */
    monthKey: string;
    /** the day the sheet shows */
    selectedKey: string | null;
    onSelectDay: ( key: string ) => void;
    /** unfinished scheduled tasks per "projectId|dayKey" */
    pending?: ReadonlyMap<string, number>;
};

/**
 * Figma `Grid / CalendarMonth`: always 5 rows × 7 columns, Monday first. A day cell selects the day (its sheet opens);
 * the project blocks inside a cell link to the project's goal tree.
 */
const MonthGrid = ( { weeks, monthKey, selectedKey, onSelectDay, pending }: Props ) => {

    return (

        <div className="flex min-h-0 flex-1 flex-col gap-1.5">

            <ol aria-hidden className={cn( "grid grid-cols-7 text-center text-[clamp(0.75rem,0.78vw,0.9375rem)] font-medium", GAP )}>
                { WEEKDAYS.map( day => <li key={day.value} className={day.value >= 6 ? "text-rose-300" : "text-white/70"}> {day.label} </li> ) }
            </ol>

            <ol aria-label="カレンダー" className={cn( "grid min-h-0 flex-1 grid-cols-7 grid-rows-[repeat(5,minmax(6.5rem,1fr))]", GAP )}>

                { weeks.flatMap( week => week.days ).map( day => {

                    const inMonth = day.key.startsWith( monthKey );
                    const selected = day.key === selectedKey;
                    const visible = day.entries.slice( 0, MAX_VISIBLE );
                    const hidden = day.entries.length - visible.length;
                    const label = `${monthNumber( day.key )}月${dayNumber( day.key )}日（${WEEKDAYS[ day.weekday - 1 ].label}）`;

                    return (

                        <li
                            key={day.key}
                            aria-current={ day.isToday ? "date" : undefined }
                            className={cn(
                                "relative flex min-h-0 flex-col gap-1 overflow-hidden bg-field/55 p-[clamp(0.25rem,0.45vw,0.625rem)] transition-colors",
                                !inMonth && "bg-field/30",
                                selected && "bg-field/85",
                                day.isToday ? "ring-2 ring-inset ring-teal" : selected && "ring-2 ring-inset ring-white/80",
                            )}
                        >

                            <button
                                type="button"
                                onClick={ () => onSelectDay( day.key ) }
                                aria-pressed={selected}
                                aria-label={`${label}${ day.isToday ? " 今日" : "" }の予定を表示`}
                                className="absolute inset-0 cursor-pointer outline-none hover:bg-white/5 focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset"
                            />

                            <span className={cn( "pointer-events-none relative flex w-fit min-w-6 items-center justify-center rounded-full px-1.5 text-[clamp(0.75rem,0.83vw,1rem)] font-semibold tabular-nums", !inMonth && "text-white/45", day.isToday && "bg-teal text-white" )}>
                                { dayNumber( day.key ) === 1 ? `${monthNumber( day.key )}/1` : dayNumber( day.key ) }
                            </span>

                            <div className={cn( "relative flex min-h-0 flex-col gap-1", !inMonth && "opacity-60" )}>
                                { visible.map( entry => (
                                    <CalendarEntryBlock key={entry.projectId} entry={entry} isPast={day.isPast} pendingCount={ pending?.get( `${entry.projectId}|${day.key}` ) ?? 0 }/>
                                ) ) }
                                { hidden > 0 && <span className="pointer-events-none px-1.5 text-[clamp(0.6875rem,0.73vw,0.875rem)] text-white/70"> +{hidden} </span> }
                            </div>

                        </li>

                    );

                } ) }

            </ol>

        </div>

    );

};

export default MonthGrid;
