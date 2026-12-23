/**
 * Calendar model: weeks and the 5-row month grid (pure, unit-tested). Days are "YYYY-MM-DD" keys in CALENDAR_TIMEZONE,
 * weeks start on Monday.
 *
 * A project is "scheduled" on a day when the day's weekday is one of its work_days and the day
 * lies within its lifespan (the day it was created .. achieve_date_goal). Work recorded on a day
 * that wasn't scheduled shows as an "extra" entry. The goal day is flagged even if it isn't a work day.
 */

import { isProjectColor, PROJECT_COLORS, type ProjectColor } from "@/lib/projects/colors";
import { normalizeWorkDays } from "@/lib/projects/work-days";
import { addDaysToKey, isoWeekdayOfKey } from "@/lib/rewards/streaks";

export type CalendarProject = {
    id: string;
    name: string;
    color: string | null;
    work_days: number[] | null;
    /** day key the project was created (in the calendar time zone) */
    createdKey: string;
    /** yyyy-MM-dd (may carry a time part, only the date is used) */
    achieve_date_goal: string | null;
};

export type CalendarEntry = {
    projectId: string;
    phaseId?: string;
    name: string;
    color: ProjectColor;
    /** scheduled = planned work day, extra = worked on a day that wasn't planned, goal = only the goal-day marker */
    kind: "scheduled" | "extra" | "goal";
    /** a task record was started or finished that day */
    worked: boolean;
    isGoalDay: boolean;
};

export type CalendarDay = {
    key: string;
    /** 1 = Mon ... 7 = Sun */
    weekday: number;
    isToday: boolean;
    isPast: boolean;
    entries: CalendarEntry[];
};

export type CalendarWeek = {
    /** weeks from the current week (-n .. +n) */
    offset: number;
    startKey: string;
    endKey: string;
    days: CalendarDay[];
};

/** Monday of the week that contains `dayKey`. */
export function weekStartKey( dayKey: string ): string {

    return addDaysToKey( dayKey, 1 - isoWeekdayOfKey( dayKey ) );

}

/** First (Monday, n weeks back) and last (Sunday, n weeks ahead) day keys the calendar covers. */
export function calendarRange( todayKey: string, weeksAround: number ) {

    const monday = weekStartKey( todayKey );

    return {
        firstKey: addDaysToKey( monday, -7 * weeksAround ),
        lastKey: addDaysToKey( monday, 7 * weeksAround + 6 ),
    };

}

type BuildInput = {
    projects: readonly CalendarProject[];
    /** projectId -> day keys with recorded work */
    workedDays: ReadonlyMap<string, ReadonlySet<string>>;
    phaseId?: string;
    scheduledDays?: ReadonlyMap<string, ReadonlySet<string>>;
    todayKey: string;
    weeksAround: number;
};

const NO_DAYS: ReadonlySet<string> = new Set();

function prepareProjects( projects: readonly CalendarProject[], workedDays: BuildInput[ "workedDays" ] ) {

    return [ ...projects ]
        .sort( ( a, b ) => a.name.localeCompare( b.name, "ja" ) || a.id.localeCompare( b.id ) )
        .map( p => ( {
            id: p.id,
            name: p.name,
            color: isProjectColor( p.color ) ? p.color : PROJECT_COLORS[0].key,
            workDays: new Set<number>( normalizeWorkDays( p.work_days ) ),
            startKey: p.createdKey,
            goalKey: p.achieve_date_goal ? p.achieve_date_goal.slice( 0, 10 ) : null,
            worked: workedDays.get( p.id ) ?? NO_DAYS,
        } ) );

}

/** The 7 days from `startKey` (a Monday) with each project's entry. */
function buildDays( startKey: string, prepared: ReturnType<typeof prepareProjects>, { phaseId, scheduledDays, todayKey }: Pick<BuildInput, "phaseId" | "scheduledDays" | "todayKey"> ): CalendarDay[] {

    const days: CalendarDay[] = [];

    for( let i = 0; i < 7; i++ ) {

        const key = addDaysToKey( startKey, i );
        const weekday = i + 1;
        const entries: CalendarEntry[] = [];

        for( const p of prepared ) {

            const inLifespan = key >= p.startKey && ( p.goalKey == null || key <= p.goalKey );
            const scheduled = ( !phaseId && inLifespan && p.workDays.has( weekday ) )
                || !!scheduledDays?.get( p.id )?.has( key );
            const worked = p.worked.has( key );
            const isGoalDay = !phaseId && p.goalKey === key;

            if( !scheduled && !worked && !isGoalDay ) continue;

            entries.push( {
                projectId: p.id,
                ...( phaseId ? { phaseId } : {} ),
                name: p.name,
                color: p.color,
                kind: scheduled ? "scheduled" : worked ? "extra" : "goal",
                worked,
                isGoalDay,
            } );

        }

        days.push( { key, weekday, isToday: key === todayKey, isPast: key < todayKey, entries } );

    }

    return days;

}

export function buildCalendarWeeks( { projects, workedDays, phaseId, scheduledDays, todayKey, weeksAround }: BuildInput ): CalendarWeek[] {

    const n = Math.max( 0, Math.floor( weeksAround ) );
    const monday = weekStartKey( todayKey );
    const prepared = prepareProjects( projects, workedDays );

    const weeks: CalendarWeek[] = [];

    for( let offset = -n; offset <= n; offset++ ) {

        const startKey = addDaysToKey( monday, offset * 7 );
        weeks.push( { offset, startKey, endKey: addDaysToKey( startKey, 6 ), days: buildDays( startKey, prepared, { phaseId, scheduledDays, todayKey } ) } );

    }

    return weeks;

}

// ---- month view (MVP 9.2): always 5 rows of 7 days, Monday first ----

export const CALENDAR_ROWS = 5;

/** "YYYY-MM" */
export function isMonthKey( value: unknown ): value is string {

    return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test( value );

}

export function monthKeyOf( dayKey: string ): string {

    return dayKey.slice( 0, 7 );

}

export function shiftMonthKey( monthKey: string, delta: number ): string {

    const index = Number( monthKey.slice( 0, 4 ) ) * 12 + ( Number( monthKey.slice( 5, 7 ) ) - 1 ) + delta;
    return `${String( Math.floor( index / 12 ) ).padStart( 4, "0" )}-${String( ( index % 12 ) + 1 ).padStart( 2, "0" )}`;

}

/**
 * The 35 days of a month's grid: from the Monday of the week of the 1st, 5 rows. A month that would need a 6th row
 * loses its last day(s) from this grid; they show in the first row of the next month's grid.
 */
export function monthGridRange( monthKey: string ) {

    const firstKey = weekStartKey( `${monthKey}-01` );
    return { firstKey, lastKey: addDaysToKey( firstKey, CALENDAR_ROWS * 7 - 1 ) };

}

export function buildCalendarMonth( { projects, workedDays, phaseId, scheduledDays, todayKey, monthKey }: Omit<BuildInput, "weeksAround"> & { monthKey: string } ): CalendarWeek[] {

    const { firstKey } = monthGridRange( monthKey );
    const prepared = prepareProjects( projects, workedDays );

    return Array.from( { length: CALENDAR_ROWS }, ( _, row ) => {

        const startKey = addDaysToKey( firstKey, row * 7 );
        return { offset: row, startKey, endKey: addDaysToKey( startKey, 6 ), days: buildDays( startKey, prepared, { phaseId, scheduledDays, todayKey } ) };

    } );

}

export function scheduledDaysByProject(
    entries: readonly Pick<import("./day-panel").CalendarScheduleEntry, "projectId" | "dayKey" | "state">[],
): Map<string, Set<string>> {
    const days = new Map<string, Set<string>>();
    for( const entry of entries ) {
        if( entry.state === "stale" ) continue;
        let keys = days.get( entry.projectId );
        if( !keys ) days.set( entry.projectId, keys = new Set() );
        keys.add( entry.dayKey );
    }
    return days;
}

/** Groups work records into day keys per project. A record counts on the day it started and the day it was finished. */
export function workedDaysByProject(
    records: readonly { project_id: string; started_at: string | null; ended_at: string | null }[],
    toKey: ( date: Date ) => string,
): Map<string, Set<string>> {

    const map = new Map<string, Set<string>>();

    for( const r of records ) {

        let set = map.get( r.project_id );
        if( !set ) map.set( r.project_id, set = new Set() );

        for( const stamp of [ r.started_at, r.ended_at ] ) {

            if( !stamp ) continue;
            const date = new Date( stamp );
            if( !Number.isNaN( date.getTime() ) ) set.add( toKey( date ) );

        }

    }

    return map;

}
