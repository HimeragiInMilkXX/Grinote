"use client";

import type { CalendarData } from "@/app/calendar/serverActions";
import { appMenuHiddenAtom } from "@/components/navigation/app-menu";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buildDayPanel, pendingCounts } from "@/lib/calendar/day-panel";
import { shiftMonthKey } from "@/lib/calendar/week";
import { phaseStatusLabel } from "@/lib/phases/roadmap";
import { projectColorHex } from "@/lib/projects/colors";
import { WEEKDAYS } from "@/lib/projects/work-days";
import { isoWeekdayOfKey } from "@/lib/rewards/streaks";
import { cn } from "@/lib/utils";
import { Check, ChevronLeft, ChevronRight, Flag, Info, X } from "lucide-react";
import { useSetAtom } from "jotai";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import DayTaskPanel from "./day-task-panel";
import MonthGrid from "./month-grid";

const FILTER = "h-9 min-w-0 max-w-[min(75vw,18rem)] rounded-none border-0 bg-field/55 px-3 text-sm font-medium";
const CHEVRON = "size-[clamp(1.75rem,2vw,2.5rem)] rounded-full text-white hover:bg-white/10";

/** "2026年 12月19日（土）" */
function sheetTitle( key: string ) {

    return `${key.slice( 0, 4 )}年 ${Number( key.slice( 5, 7 ) )}月${Number( key.slice( 8, 10 ) )}日（${WEEKDAYS[ isoWeekdayOfKey( key ) - 1 ].label}）`;

}

/**
 * Figma `Page / Global / Calendar`: month title with chevrons, the 5-row month grid, and (Calendar / DaySelected) the day
 * sheet on the right. The hamburger is hidden while the sheet is open (the sheet's ✕ takes its place).
 */
const CalendarView = ( { data }: { data: CalendarData } ) => {

    const router = useRouter();
    const setMenuHidden = useSetAtom( appMenuHiddenAtom );
    const [ selectedKey, setSelectedKey ] = useState<string | null>( null );

    const project = data.projects.find( item => item.id === data.projectId );
    const phaseLabel = data.phase ? `フェーズ${data.phase.position}：${data.phase.title}（${phaseStatusLabel(data.phase)}）` : "すべてのフェーズ";
    const isCurrentMonth = data.monthKey === data.todayMonthKey;
    const year = Number( data.monthKey.slice( 0, 4 ) );
    const month = Number( data.monthKey.slice( 5, 7 ) );

    function href( monthKey: string, projectId: string | null, phaseId?: string | null ) {

        const query = new URLSearchParams();
        if( monthKey !== data.todayMonthKey ) query.set( "month", monthKey );
        if( projectId ) query.set( "project", projectId );
        if( phaseId ) query.set( "phase", phaseId );
        return query.size ? `/calendar?${query}` : "/calendar";

    }

    const goToMonth = ( monthKey: string ) => router.push( href( monthKey, data.projectId, data.phase?.id ), { scroll: false } );
    const selectScope = ( projectId: string | null, phaseId?: string ) => router.push( href( data.monthKey, projectId, phaseId ), { scroll: false } );

    // ←/→ change the month, Esc closes the sheet
    useEffect( () => {

        function onKey( e: KeyboardEvent ) {

            if( e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey ) return;
            const target = e.target as HTMLElement | null;
            if( target?.closest( "input, textarea, select, [contenteditable=true], [role=combobox], [role=listbox], [role=dialog]" ) ) return;

            if( e.key === "Escape" ) setSelectedKey( null );
            else if( e.key === "ArrowLeft" ) goToMonth( shiftMonthKey( data.monthKey, -1 ) );
            else if( e.key === "ArrowRight" ) goToMonth( shiftMonthKey( data.monthKey, 1 ) );

        }

        window.addEventListener( "keydown", onKey );
        return () => window.removeEventListener( "keydown", onKey );

    } );

    useEffect( () => {

        setMenuHidden( selectedKey !== null );
        return () => setMenuHidden( false );

    }, [ selectedKey, setMenuHidden ] );

    const pending = useMemo( () => pendingCounts( data.scheduleEntries, data.todayKey ), [ data.scheduleEntries, data.todayKey ] );

    const panel = useMemo( () => selectedKey ? buildDayPanel( {
        projects: data.panelProjects,
        plans: data.plans,
        entries: data.scheduleEntries,
        focusKey: selectedKey,
        todayKey: data.todayKey,
    } ) : null, [ data, selectedKey ] );

    const open = selectedKey !== null;

    return (

        <div
            style={{ "--sheet-w": "clamp(18rem,21.9vw,26.25rem)" } as React.CSSProperties}
            className={cn( "flex min-h-0 flex-1 flex-col gap-[clamp(0.5rem,1.4vh,1.25rem)] transition-[padding] duration-200", open && "xl:pr-[calc(var(--sheet-w)-clamp(1rem,4.2vw,5rem)+1.5rem)]" )}
        >

            <header className="flex flex-wrap items-center gap-x-[clamp(0.75rem,1.5vw,1.75rem)] gap-y-2">

                <h1 className="flex items-center text-[clamp(2rem,3.33vw,4rem)] leading-normal font-semibold whitespace-nowrap text-white">
                    {year}年 {month}月{ isCurrentMonth && "（今月）" }
                </h1>

                <div className="flex items-center gap-1">
                    <Button type="button" variant="ghost" size="icon" className={CHEVRON} aria-label="前の月" onClick={() => goToMonth( shiftMonthKey( data.monthKey, -1 ) )}>
                        <ChevronLeft className="size-full p-1" strokeWidth={1.5}/>
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className={CHEVRON} aria-label="次の月" onClick={() => goToMonth( shiftMonthKey( data.monthKey, 1 ) )}>
                        <ChevronRight className="size-full p-1" strokeWidth={1.5}/>
                    </Button>
                    { !isCurrentMonth && (
                        <Button type="button" variant="secondary" className="ml-2 h-8 rounded-full px-3 text-sm" onClick={() => goToMonth( data.todayMonthKey )}>
                            今月
                        </Button>
                    ) }
                </div>

                <div className="ml-auto flex flex-wrap items-center gap-2 pr-[clamp(2.5rem,4vw,4.5rem)]">

                    { data.projects.length > 0 && (
                        <>
                            <Select value={data.projectId ?? ""} onValueChange={id => selectScope( id || null )}>
                                <SelectTrigger aria-label="プロジェクト" className={FILTER}>
                                    <SelectValue>{project?.name ?? "すべてのプロジェクト"}</SelectValue>
                                </SelectTrigger>
                                <SelectContent alignItemWithTrigger={false}>
                                    <SelectItem value="">すべてのプロジェクト</SelectItem>
                                    {data.projects.map( item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem> )}
                                </SelectContent>
                            </Select>

                            { project && (
                                <Select value={data.phase?.id ?? ""} onValueChange={id => selectScope( project.id, id || undefined )}>
                                    <SelectTrigger aria-label="フェーズ" className={cn( FILTER, "max-w-[min(75vw,22rem)]" )}>
                                        <SelectValue>{phaseLabel}</SelectValue>
                                    </SelectTrigger>
                                    <SelectContent alignItemWithTrigger={false}>
                                        <SelectItem value="">すべてのフェーズ</SelectItem>
                                        {data.phases.map( phase => (
                                            <SelectItem key={phase.id} value={phase.id}>
                                                フェーズ{phase.position}：{phase.title}（{phaseStatusLabel(phase)}）
                                            </SelectItem>
                                        ) )}
                                    </SelectContent>
                                </Select>
                            ) }
                        </>
                    ) }

                    <Popover>
                        <PopoverTrigger render={ <Button type="button" variant="ghost" size="icon" className="size-9 rounded-full text-white/80 hover:text-white" aria-label="凡例"/> }>
                            <Info/>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-80 gap-3 text-xs">
                            { data.legend.length > 0 && (
                                <ul className="flex flex-wrap gap-x-4 gap-y-1.5" aria-label="プロジェクト">
                                    { [ ...data.legend ].sort( ( a, b ) => a.name.localeCompare( b.name, "ja" ) ).map( item => (
                                        <li key={item.id} className="flex items-center gap-1.5">
                                            <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: projectColorHex( item.color ) }}/>
                                            { item.name }
                                        </li>
                                    ) ) }
                                </ul>
                            ) }
                            <ul className="flex flex-col gap-1.5 text-muted-foreground" aria-label="凡例">
                                <li className="flex items-center gap-1.5"><Check size={12} strokeWidth={3}/> 作業済み</li>
                                <li className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-5 rounded-sm bg-slate-600 opacity-45"/> 未実施</li>
                                <li className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-5 rounded-sm border border-dashed border-slate-400"/> 予定外の作業</li>
                                <li className="flex items-center gap-1.5"><Flag size={12}/> 目標達成日</li>
                                <li className="flex items-center gap-1.5"><span aria-hidden className="rounded-full border bg-background px-1.5 text-[0.65rem] text-foreground">2</span> 残りの予定タスク</li>
                                <li> 日付を押すとその日の予定を表示・ブロックを押すとゴールツリーが開きます </li>
                            </ul>
                        </PopoverContent>
                    </Popover>

                </div>

                <p role="status" className="sr-only">{`${year}年${month}月・${project ? `${project.name}・${phaseLabel}` : "すべてのプロジェクト"}`}</p>

            </header>

            <MonthGrid weeks={data.weeks} monthKey={data.monthKey} selectedKey={selectedKey} onSelectDay={key => setSelectedKey( current => current === key ? null : key )} pending={pending}/>

            { open && panel && selectedKey && (
                <aside
                    aria-label={`${sheetTitle( selectedKey )}の予定`}
                    className="fixed inset-y-0 right-0 z-40 flex w-full flex-col gap-3.5 overflow-y-auto border border-line bg-background px-5 py-6 lg:w-[var(--sheet-w)]"
                >
                    <div className="flex items-start justify-between gap-3">
                        <h2 className="text-[clamp(1.125rem,1.15vw,1.375rem)] leading-snug font-bold text-white">
                            { sheetTitle( selectedKey ) }
                            { selectedKey === data.todayKey && <span className="ml-2 align-middle text-sm font-medium text-teal">今日</span> }
                        </h2>
                        <button type="button" onClick={() => setSelectedKey( null )} aria-label="閉じる" className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-sm text-white/80 outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50">
                            <X className="size-5" strokeWidth={2.5}/>
                        </button>
                    </div>
                    <DayTaskPanel panel={panel} todayKey={data.todayKey} phase={data.phase}/>
                </aside>
            ) }

        </div>

    );

};

export default CalendarView;
