"use client";

import { assistantPageContextAtom } from "@/atoms/assistant_page_context_atom";
import { scheduleVersionAtom } from "@/atoms/schedule_atoms";
import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatWeekRange } from "@/lib/calendar/week-range";
import { isPickableDay, isWorkDayKey } from "@/lib/next-action/schedule";
import { workDayNames, WEEKDAYS } from "@/lib/projects/work-days";
import { addDaysToKey, isoWeekdayOfKey } from "@/lib/rewards/streaks";
import { applyScheduleChanges, getScheduleView, type ScheduleActionResult } from "@/lib/schedule/actions";
import type { ScheduleView } from "@/lib/schedule/data";
import { entriesForDay, overdueEntries, weekDayKeys } from "@/lib/schedule/days";
import type { ScheduleEntry } from "@/lib/schedule/types";
import { cn } from "@/lib/utils";
import type { TaskNodeType } from "@/types/flow";
import type { Edge } from "@xyflow/react";
import { useAtomValue, useSetAtom } from "jotai";
import { ChevronRight, Check, Flag, Info, Repeat } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import CarryOverDialog from "./carry-over-dialog";
import ScheduleGraph, { type ScheduleGraphState } from "./schedule-graph";

type Props = {
    initialView: ScheduleView;
    weeks: string[];
    currentIndex: number;
    nodes: TaskNodeType[];
    edges: Edge[];
};

const dayNumber = ( key: string ) => Number( key.slice( 8, 10 ) );
const monthNumber = ( key: string ) => Number( key.slice( 5, 7 ) );

const PANEL_BUTTON = "inline-flex h-8 cursor-pointer items-center justify-center rounded-none px-3 text-xs font-bold text-white outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45";

/** The week's day to show first: today when it is in the week, else the first day with entries, else Monday. */
function initialFocus( view: ScheduleView, startKey: string ): string {

    const keys = weekDayKeys( startKey );
    if( keys.includes( view.todayKey ) ) return view.todayKey;
    return keys.find( k => view.entries.some( e => e.dayKey === k ) ) ?? keys[ 0 ];

}

/**
 * Figma `Page / Project / Schedule`: the goal tree on the left (the tasks of the focused day are highlighted) and the week's seven
 * days on the panel. A day row expands to its tasks (the chevron starts one); 編集 turns the tree into a picker for the focused day.
 */
export default function ScheduleScreen( { initialView, weeks, currentIndex, nodes, edges }: Props ) {

    const [ view, setView ] = useState( initialView );
    const [ index, setIndex ] = useState( currentIndex );
    const [ focusKey, setFocusKey ] = useState( () => initialFocus( initialView, weeks[ currentIndex ] ) );
    const [ picking, setPicking ] = useState( false );
    const [ picked, setPicked ] = useState<Set<string>>( new Set() );
    const [ busy, startTransition ] = useTransition();

    // the assistant knows the page and the focused day
    const setPageContext = useSetAtom( assistantPageContextAtom );
    useEffect( () => { setPageContext( { page: "schedule", day: focusKey } ); }, [ focusKey, setPageContext ] );
    useEffect( () => () => setPageContext( { page: "other" } ), [ setPageContext ] );

    // reload when the schedule changed elsewhere (the assistant's proposal card)
    const version = useAtomValue( scheduleVersionAtom );
    const firstVersion = useRef( version );
    useEffect( () => {
        if( version === firstVersion.current ) return;
        getScheduleView( initialView.projectId ).then( res => { if( res.ok ) setView( res.view ); } );
    }, [ version, initialView.projectId ] );

    const startKey = weeks[ index ] ?? weeks[ currentIndex ];
    const keys = weekDayKeys( startKey );
    const isCurrent = index === currentIndex;

    const goToWeek = useCallback( ( next: number ) => {

        if( next < 0 || next >= weeks.length || picking ) return;
        setIndex( next );
        setFocusKey( initialFocus( view, weeks[ next ] ) );

    }, [ weeks, view, picking ] );

    // ←/→ change the week (not while typing)
    useEffect( () => {

        const onKey = ( e: KeyboardEvent ) => {
            const t = e.target as HTMLElement | null;
            if( t && ( t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable ) ) return;
            if( e.key === "ArrowLeft" ) goToWeek( index - 1 );
            if( e.key === "ArrowRight" ) goToWeek( index + 1 );
        };

        window.addEventListener( "keydown", onKey );
        return () => window.removeEventListener( "keydown", onKey );

    }, [ goToWeek, index ] );

    const focusEntries = useMemo( () => entriesForDay( view.entries, focusKey, view.todayKey ), [ view.entries, focusKey, view.todayKey ] );
    const canPickDay = isPickableDay( focusKey, view.todayKey, view.goalKey );

    // the graph: which nodes are on the focused day, which can be picked
    const graphState: ScheduleGraphState = useMemo( () => {

        const marks: ScheduleGraphState[ "marks" ] = {};
        for( const e of focusEntries ) {
            if( e.state === "stale" ) continue;
            const m = marks[ e.nodeId ] ??= { pending: 0, done: 0 };
            if( e.state === "done" ) m.done++; else m.pending++;
        }

        return {
            marks,
            picking,
            pickable: new Set( view.nodes.filter( n => n.state === "schedulable" || n.state === "blocked" ).map( n => n.id ) ),
            picked,
            badge: focusKey === view.todayKey ? "今日" : "予定",
        };

    }, [ focusEntries, picking, picked, view.nodes, focusKey, view.todayKey ] );

    const pendingNodeIds = useCallback( () => new Set( focusEntries.filter( e => e.state === "open" ).map( e => e.nodeId ) ), [ focusEntries ] );

    function startPicking() {

        if( !canPickDay ) return;
        setPicked( pendingNodeIds() );
        setPicking( true );

    }

    function togglePick( nodeId: string ) {

        setPicked( prev => { const next = new Set( prev ); if( next.has( nodeId ) ) next.delete( nodeId ); else next.add( nodeId ); return next; } );

    }

    function apply( run: () => Promise<ScheduleActionResult>, success: string ) {

        return new Promise<boolean>( resolve => startTransition( async () => {

            const res = await run();
            if( res.view ) setView( res.view );

            if( !res.ok ) {
                toast.error( res.message, { description: res.problems?.join( "\n" ) } );
                resolve( false );
                return;
            }

            toast.success( success, res.warnings.length ? { description: res.warnings.join( "\n" ) } : undefined );
            resolve( true );

        } ) );

    }

    async function savePicks() {

        const before = pendingNodeIds();
        const add = [ ...picked ].filter( id => !before.has( id ) ).map( node_id => ( { node_id, date: focusKey, count: 1 } ) );
        const remove = focusEntries.filter( e => e.state === "open" && !picked.has( e.nodeId ) ).map( e => ( { item_id: e.id } ) );

        if( add.length === 0 && remove.length === 0 ) { setPicking( false ); return; }

        const ok = await apply( () => applyScheduleChanges( view.projectId, { add, remove } ), "予定を保存しました" );
        if( ok ) setPicking( false );

    }

    const startable = ( e: ScheduleEntry ) => e.startable && e.state !== "done" && e.state !== "stale" && e.dayKey <= view.todayKey;

    return (

        <ProjectScene>

            <ScheduleGraph nodes={nodes} edges={edges} state={graphState} onPick={togglePick}/>

            <TrapeziumPanel shape="wide" contentClassName="flex min-h-0 flex-col pt-[11dvh] pr-[5.4vw] pb-[13dvh] pl-[2.6vw]">

                <div className="flex shrink-0 items-center justify-end gap-3">

                    <Popover>
                        <PopoverTrigger aria-label="スケジュールの説明" className="cursor-pointer rounded-full text-white/60 outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50">
                            <Info className="size-[clamp(1.1rem,1.4vw,1.6rem)]"/>
                        </PopoverTrigger>
                        <PopoverContent side="left" align="start" className="w-80 gap-2">
                            <p className="text-sm"> これからの日に、ゴールツリーのタスクを自分で割り当てます。AIに手伝ってもらいたいときはアシスタントに頼んでください。 </p>
                            <ul className="flex flex-col gap-1 text-xs text-muted-foreground" aria-label="凡例">
                                <li> 作業日：{ view.workDays.length ? workDayNames( view.workDays, "ja" ).join( "・" ) : "毎日" } </li>
                                <li> 1日の目標：{ view.goalMinutes ? `${view.goalMinutes}分` : "未設定" } </li>
                                <li> 日を選んで 編集 を押すと、ツリーから予定を選べます </li>
                                <li> 完了した予定は変更できません </li>
                            </ul>
                        </PopoverContent>
                    </Popover>

                    <h1 className="text-[clamp(1.75rem,2.5vw,3rem)] leading-normal font-medium whitespace-nowrap text-white"> スケジュール </h1>

                </div>

                <ol aria-label={formatWeekRange( startKey, addDaysToKey( startKey, 6 ) )} className="mt-[3dvh] flex min-h-0 flex-1 flex-col gap-[clamp(.5rem,1.7dvh,1.1rem)] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                    { keys.map( key => {

                        const weekday = WEEKDAYS[ isoWeekdayOfKey( key ) - 1 ];
                        const isToday = key === view.todayKey;
                        const isPast = key < view.todayKey;
                        const afterGoal = !!view.goalKey && view.goalKey >= view.todayKey && key > view.goalKey;
                        const workDay = isWorkDayKey( key, view.workDays );
                        const entries = entriesForDay( view.entries, key, view.todayKey );
                        const planned = entries.filter( e => e.state !== "stale" ).length;
                        const left = entries.filter( e => e.state === "open" || e.state === "overdue" ).length;
                        const focused = key === focusKey;
                        const summary = planned > 0 ? `予定${planned}タスク/残り${left}` : "";

                        return (

                            <li key={key} aria-current={ isToday ? "date" : undefined } className={cn( "shrink-0 bg-field/30 text-white", ( !workDay || isPast || afterGoal ) && !focused && "opacity-38", focused && "border-2 border-teal bg-field/95" )}>

                                <button type="button" aria-expanded={focused} disabled={picking && !focused} onClick={() => setFocusKey( key )}
                                    className="grid min-h-[clamp(2.75rem,5.65dvh,3.8rem)] w-full cursor-pointer grid-cols-[1fr_auto_1fr] items-center px-[clamp(.75rem,1.25vw,1.5rem)] text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed">

                                    <span className="flex items-center gap-2 text-[clamp(1rem,1.25vw,1.5rem)] font-light tracking-[0.12em] whitespace-nowrap">
                                        { weekday.label }（{ isToday ? "今日" : `${monthNumber( key )}/${dayNumber( key )}` }）
                                        { key === view.goalKey && <span className="inline-flex items-center gap-0.5 text-[0.55em] tracking-normal text-highlight"><Flag className="size-[1em]"/>目標日</span> }
                                    </span>

                                    <span className={cn( "text-center text-[clamp(.7rem,.83vw,1rem)] font-light tracking-[0.08em] whitespace-nowrap", focused && "invisible" )}>{summary}</span>

                                    <span className={cn( "text-right text-[clamp(.7rem,.83vw,1rem)] font-light tracking-[0.08em] whitespace-nowrap", !focused && "invisible" )}>{ summary || "予定なし" }</span>

                                </button>

                                { focused && entries.length > 0 && (
                                    <ul className="grid grid-cols-2 gap-x-[1.5vw] gap-y-1.5 px-[clamp(.75rem,1.25vw,1.5rem)] pb-3">
                                        { entries.map( e => (
                                            <li key={e.id} className="flex min-w-0 items-center justify-between gap-2 text-[clamp(.7rem,.83vw,1rem)] tracking-[0.08em]">
                                                <span className={cn( "flex min-w-0 items-center gap-1", e.state === "done" && "text-white/55 line-through", e.state === "stale" && "text-white/40" )}>
                                                    { e.state === "done" ? <Check className="size-3.5 shrink-0 text-teal"/> : e.isLoop ? <Repeat className="size-3 shrink-0 text-white/60" aria-label="繰り返し"/> : null }
                                                    <span className="truncate" title={e.name}>{ e.name }</span>
                                                    { e.state === "overdue" && <span className="shrink-0 text-[0.8em] text-[#ff9292]">未完了</span> }
                                                </span>
                                                { startable( e )
                                                    ? <Link href={`/project/${view.projectId}/onair?nodeId=${e.nodeId}`} aria-label={`${e.name}を始める`} className="shrink-0 text-white outline-none hover:text-teal focus-visible:ring-3 focus-visible:ring-ring/50"><ChevronRight className="size-4"/></Link>
                                                    : <ChevronRight aria-hidden className="size-4 shrink-0 text-white/25"/> }
                                            </li>
                                        ) ) }
                                    </ul>
                                ) }

                            </li>

                        );

                    } ) }

                </ol>

                <div className="mt-[2.4dvh] flex shrink-0 items-center justify-between gap-3 text-[clamp(.7rem,.83vw,1rem)] select-none">

                    <div className="flex items-center gap-2">
                        { picking ? (
                            <>
                                <button type="button" className={`${PANEL_BUTTON} bg-teal hover:bg-teal/85`} onClick={savePicks} disabled={busy}> { busy ? "保存中…" : "保存" } </button>
                                <button type="button" className={`${PANEL_BUTTON} bg-selected hover:bg-selected/70`} onClick={() => setPicking( false )} disabled={busy}> 取消 </button>
                            </>
                        ) : (
                            <button type="button" className={`${PANEL_BUTTON} bg-teal hover:bg-teal/85`} onClick={startPicking} disabled={!canPickDay} title={ canPickDay ? "ツリーから、この日のタスクを選びます" : "過去の日や目標日より後の日には追加できません" }> 編集 </button>
                        ) }
                    </div>

                    <div className="flex items-center gap-4 text-white/55">
                        { !isCurrent && <button type="button" className="cursor-pointer outline-none hover:text-white focus-visible:text-white" onClick={() => goToWeek( currentIndex )} disabled={picking}>今週</button> }
                        <button type="button" className="cursor-pointer outline-none hover:text-white focus-visible:text-white disabled:pointer-events-none disabled:opacity-40" onClick={() => goToWeek( index - 1 )} disabled={ index <= 0 || picking }>{`< 前の週`}</button>
                        <span className="font-medium text-white tabular-nums" aria-live="polite">{ formatWeekRange( startKey, addDaysToKey( startKey, 6 ) ) }</span>
                        <button type="button" className="cursor-pointer outline-none hover:text-white focus-visible:text-white disabled:pointer-events-none disabled:opacity-40" onClick={() => goToWeek( index + 1 )} disabled={ index >= weeks.length - 1 || picking }>{`次の週 >`}</button>
                    </div>

                </div>

            </TrapeziumPanel>

            <CarryOverDialog projectId={view.projectId} todayKey={view.todayKey} goalKey={view.goalKey} entries={overdueEntries( view.entries )} onApplied={ res => setView( res.view ) }/>

        </ProjectScene>

    );

}
