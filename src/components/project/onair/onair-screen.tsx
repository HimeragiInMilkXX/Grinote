"use client"

import { abandonTask, finishTask, timerAction } from "@/app/project/[projectId]/(ready)/onair/serverActions";
import { assistantPageContextAtom } from "@/atoms/assistant_page_context_atom";
import { timerVersionAtom } from "@/atoms/timer_atoms";
import { isLoadingAtom } from "@/components/miscellaneous/loading-overlay";
import OnAirCharacter from "@/components/project/character/onair-character";
import DashboardFlameBadge from "@/components/project/dashboard/dashboard-flame-badge";
import ShortcutSlotsBar from "@/components/mini-tools/shortcut-slots-bar";
import { useMiniTools } from "@/components/mini-tools/mini-tools-context";
import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useServerClock } from "@/hooks/useServerClock";
import { useTutorialStep } from "@/hooks/useTutorialStep";
import { formatClock } from "@/lib/mini-tools/format";
import { TIMER_CONFIG, TIMER_MODE_INFO } from "@/lib/timer/config";
import type { TimerChoice, TimerEvent } from "@/lib/timer/types";
import { TIMER_MODES } from "@/lib/timer/types";
import { timerView } from "@/lib/timer/view";
import type { StreakStatus } from "@/lib/rewards/streaks";
import { cn } from "@/lib/utils";
import type { MaterialSummary } from "@/types/materials";
import { OnAirRecord } from "@/types/records";
import { useSetAtom } from "jotai";
import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import { toast } from "sonner";
import OnAirMaterialsSheet from "./onair-materials-sheet";
import OnAirTaskHeading from "./onair-task-detail";
import { AbandonDialog, BreakEndDialog, BreakOfferDialog, PauseReasonDialog, StarterCheckDialog, TimerChangeDialog } from "./timer/timer-dialogs";
import { notifyTimer } from "./timer/timer-notify";

/** The task goal (its time_limit) shown next to the clock (ms; 0 = no goal). */
export interface OnAirGoals {
    taskGoalMs: number;
}

interface Props {
    activeTask: OnAirRecord;
    serverNow: number;
    goals: OnAirGoals;
    project: Project;
    characterName: string;
    givenName: string;
    level: number;
    /** progress inside the current level, 0–1 */
    xpProgress: number;
    streak: StreakStatus | null;
    dailyStreak: number;
    heading: ComponentProps<typeof OnAirTaskHeading>;
    /** the tree node of a tree task (null for a 単発タスク, whose name and description go to the assistant instead) */
    nodeId: string | null;
    linkedMaterials: MaterialSummary[];
}

/** "17:17" in the browser's time zone. */
const clockTime = ( ms: number ) => new Date( ms ).toLocaleTimeString( "ja-JP", { hour: "2-digit", minute: "2-digit", hour12: false } );

const BUTTON = "flex h-[clamp(2.75rem,5.2dvh,3.5rem)] items-center justify-center text-[clamp(1rem,1.25vw,1.5rem)] font-medium text-white outline-none transition-[background-color,opacity] focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40";
const DARK_BUTTON = `${BUTTON} cursor-pointer bg-dark hover:bg-deep`;

/**
 * Figma `Page / Project / OnAir`: the working character, 一時停止 / 作業に戻る and 諦める on the left; the task, the time
 * management, the tool shortcuts and 休憩する / 完成 on the diagonal panel. Everything about the work timer lives here
 * (the machine and its rules stay in `src/lib/timer`, `docs/work-timer.md`).
 */
const OnAirScreen = ( { activeTask, serverNow, goals, project, characterName, givenName, level, xpProgress, streak, dailyStreak, heading, nodeId, linkedMaterials }: Props ) => {

    // For onboarding
    const completeTutorialStep = useTutorialStep( activeTask.project_id );

    useEffect( () => {

        completeTutorialStep( 2 )

    }, [])

    const [ task, setTask ] = useState<OnAirRecord>( activeTask );
    const [ busy, setBusy ] = useState( false );
    const setOverlay = useSetAtom( isLoadingAtom );
    const bumpTimerVersion = useSetAtom( timerVersionAtom );
    const [ ended, setEnded ] = useState( false );
    const [ dialog, setDialog ] = useState<null | "pause" | "abandon" | "change">( null );
    const [ changeInitial, setChangeInitial ] = useState<TimerChoice | null>( null );
    const [ breakEndDismissed, setBreakEndDismissed ] = useState( false );
    const [ materialsOpen, setMaterialsOpen ] = useState( false );
    const [ materialsCount, setMaterialsCount ] = useState( linkedMaterials.length );
    const onMaterialsCount = useCallback( ( n: number ) => setMaterialsCount( n ), [] );

    const { now, sync } = useServerClock( serverNow );
    const miniTools = useMiniTools();

    const timer = task.timer!;
    const view = timerView( timer, now );

    // the assistant knows which task is on air
    const setPageContext = useSetAtom( assistantPageContextAtom );
    const spontaneousName = nodeId ? null : heading.task.task_name;
    const spontaneousDescription = nodeId ? null : heading.task.description;

    useEffect( () => {

        setPageContext( nodeId
            ? { page: "onair", node_id: nodeId }
            : { page: "onair", spontaneous: { task_name: spontaneousName ?? "", ...( spontaneousDescription ? { description: spontaneousDescription } : {} ) } } );

        return () => setPageContext( { page: "other" } );

    }, [ nodeId, spontaneousName, spontaneousDescription, setPageContext ] );

    const act = async ( event: TimerEvent ) => {
        if( busy ) return false;
        setBusy( true );
        try {
            const res = await timerAction( task.id, task.project_id, event );
            sync( res.serverNow );
            if( res.record ) setTask( res.record );
            bumpTimerVersion( v => v + 1 );
            if( !res.ok ) toast.error( res.message );
            return res.ok;
        } catch {
            toast.error( "通信に失敗しました" );
            return false;
        } finally {
            setBusy( false );
        }
    };

    // ---- automatic transitions and notices ----

    // a countdown session reached its end: the server closes it at the exact scheduled end
    const dueSent = useRef<string | null>( null );
    useEffect( () => {
        const key = `${timer.phaseStartedAt}:${timer.sessionWorkMs}`;
        if( view.sessionDue && dueSent.current !== key && !busy ) {
            dueSent.current = key;
            notifyTimer( "セッション終了！", timer.mode === "pomodoro" ? "休憩しますか？" : "10分休憩しますか？" );
            void act( { type: "session_due" } );
        }
    } );

    // 10-min starter done
    const starterNotified = useRef( false );
    useEffect( () => {
        if( view.starterCheck && !starterNotified.current ) {
            starterNotified.current = true;
            notifyTimer( "10分たちました！", "このまま続けますか？" );
        }
        if( !view.starterCheck ) starterNotified.current = false;
    }, [ view.starterCheck ] );

    // flowtime: suggest a break (never forced). The suggestion itself is the inline row under the session summary.
    const suggested = useRef<number | null>( null );
    useEffect( () => {
        if( !view.suggestBreak || suggested.current === timer.suggestionSnoozedAtMs ) return;
        suggested.current = timer.suggestionSnoozedAtMs;
        notifyTimer( `${Math.round( view.sessionFocusMs / 60_000 )}分集中しました`, "10分休憩しませんか？", { sound: true } );
    }, [ view.suggestBreak ] );

    // scheduled break over
    const breakEndNotified = useRef<number | null>( null );
    useEffect( () => {
        if( view.breakOver && breakEndNotified.current !== timer.phaseStartedAt ) {
            breakEndNotified.current = timer.phaseStartedAt;
            setBreakEndDismissed( false );
            notifyTimer( "休憩終了", "次のセッションを始めましょう" );
        }
    }, [ view.breakOver ] );

    // custom break: a notice every 5 minutes, the clock stays hidden
    const lastBreakNotice = useRef( 0 );
    useEffect( () => {
        if( timer.phase !== "break" || timer.breakEndsAt != null ) { lastBreakNotice.current = 0; return; }
        const k = Math.floor( view.breakElapsedMs / TIMER_CONFIG.customBreakNoticeMs );
        if( k > lastBreakNotice.current ) {
            lastBreakNotice.current = k;
            notifyTimer( `休憩して${k * TIMER_CONFIG.customBreakNoticeMs / 60_000}分たちました`, "準備ができたら作業に戻りましょう" );
        }
    } );

    // The goal notices (task goal time, daily goal) are fired by GoalNoticeWatcher on every page.

    // tab title
    useEffect( () => {
        const base = "Grinote";
        const label = timer.phase === "break" && timer.breakEndsAt == null ? "休憩中"
            : timer.phase === "paused" ? "一時停止"
            : view.clockMs != null ? formatClock( view.clockMs ) : "";
        document.title = label ? `${label} | ${base}` : base;
        return () => { document.title = base; };
    } );

    // ---- actions ----

    // both end in a server redirect: block the page until the next one is shown
    // the mini tools' last clicks are saved first (and a mini-timer run still open is logged)
    const complete = async () => {
        setEnded( true );
        setOverlay( "タスクを完成しています…" );
        await miniTools.flush( { logOpenTimer: true } );
        await finishTask( task.id, task.project_id );
    };

    const abandon = async () => {
        setEnded( true );
        setOverlay( "タスクを終了しています…" );
        await miniTools.flush( { logOpenTimer: true } );
        await abandonTask( task.id, task.project_id );
    };

    const changeTimer = async ( choice: TimerChoice ) => {
        const ok = await act( timer.mode === "starter" && timer.phase !== "break"
            ? { type: "starter_switch", mode: choice.mode, config: choice.config }
            : { type: "change_mode", mode: choice.mode, config: choice.config } );
        if( ok ) setDialog( null );
    };

    const openChange = ( initial: TimerChoice | null ) => {
        setChangeInitial( initial );
        setDialog( "change" );
    };

    const starterNeedsSwitch = timer.mode === "starter" && timer.starterRemainingMs <= 0 && !timer.sessionOpen;
    const isCustomBreak = timer.phase === "break" && timer.breakEndsAt == null;
    const working = timer.phase === "work";
    // paused, on a break or waiting at the break offer: the right panel is off, except the timer change
    const locked = !working;
    const disabled = busy || ended;
    const canChangeTimer = !disabled && ( timer.phase === "break" || starterNeedsSwitch );

    const goalMs = goals.taskGoalMs;
    const goalReached = goalMs > 0 && view.liveFocusMs >= goalMs;
    // start + task goal + every pause and break so far = now + the focus still missing
    const plannedEndMs = goalMs > 0 && !goalReached ? now + ( goalMs - view.liveFocusMs ) : null;
    const startedMs = new Date( task.started_at ).getTime();

    const phasePill = (
        timer.phase === "paused" ? "一時停止中"
        : timer.phase === "awaiting" ? "セッション終了"
        : timer.phase === "break"
            ? `${ isCustomBreak ? "休憩中" : timer.breakSource === "long" ? "長い休憩中" : "休憩中" }${ view.clockMs != null && !isCustomBreak ? `（残り ${formatClock( view.clockMs )}）` : "" }`
        : null
    );

    // the smaller clock under the task's elapsed time: the session (or the break) the timer is in
    const sessionLine = (
        isCustomBreak ? "ゆっくり休んでください（5分ごとにお知らせします）"
        : timer.phase === "awaiting" ? "セッション終了"
        : timer.phase === "break" ? ( view.clockMs != null ? `休憩 残り ${formatClock( view.clockMs )}` : null )
        : view.clockMs != null ? `${ view.direction === "down" ? "セッション残り" : "セッション" } ${formatClock( view.clockMs )}${ timer.mode === "starter" && view.direction === "up" ? "（10分達成！）" : "" }`
        : null
    );

    // the left button: 一時停止 while working, 作業に戻る otherwise
    const resume = () => {
        if( starterNeedsSwitch ) return openChange( null );
        void act( timer.phase === "break" ? { type: "end_break" } : { type: "resume" } );
    };

    const modeInfo = TIMER_MODE_INFO[ timer.mode ];

    const select = (
        <DropdownMenu>
            <DropdownMenuTrigger
                disabled={!canChangeTimer}
                aria-label="タイムマネジメント手法を選ぶ"
                className="flex h-[5.65dvh] min-h-10 w-full cursor-pointer items-center gap-3 bg-surface-row px-[clamp(.75rem,1vw,1.25rem)] text-left text-white outline-none transition-colors hover:bg-surface-control focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-surface-row"
            >
                <span className="flex min-w-0 grow flex-col">
                    <span className="truncate text-[clamp(.8rem,.94vw,1.125rem)] font-semibold">{ modeInfo.label }</span>
                    <span className="truncate text-[clamp(.62rem,.7vw,.8rem)] text-white/55">{ modeInfo.pattern }</span>
                </span>
                <ChevronDown className="size-4 shrink-0 text-white/70"/>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[min(92vw,26rem)] bg-dark p-0">
                { TIMER_MODES.map( mode => {
                    const m = TIMER_MODE_INFO[ mode ];
                    const current = mode === timer.mode;
                    return (
                        <DropdownMenuItem
                            key={mode}
                            disabled={current && mode !== "flowtime"}
                            onClick={ () => openChange( mode === "flowtime" ? { mode, config: { flowSuggestMin: timer.config.flowSuggestMin ?? TIMER_CONFIG.flowtime.defaultSuggestMin } } : { mode } ) }
                            className="flex items-center gap-3 rounded-none border-b border-white/10 px-4 py-3 last:border-b-0"
                        >
                            <Check className={cn( "size-4 shrink-0 text-teal", !current && "invisible" )}/>
                            <span className="flex grow flex-col items-end text-right">
                                <span className={cn( "text-sm font-semibold", current && "text-teal" )}>{ m.label }</span>
                                <span className="text-xs text-white/60">{ m.pattern }</span>
                            </span>
                        </DropdownMenuItem>
                    );
                } ) }
            </DropdownMenuContent>
        </DropdownMenu>
    );

    return (

        <ProjectScene>

            {/* ---- the diagonal panel (positions in dvh / vw of the 1920×1080 Figma frame `Page / Project / OnAir`) ---- */}
            <TrapeziumPanel shape="narrow" contentClassName="overflow-hidden">

                <p className="absolute top-[3.6dvh] right-[8.2vw] text-[clamp(1rem,1.25vw,1.5rem)] font-extralight whitespace-nowrap text-white" suppressHydrationWarning>
                    現在時刻：<span className="font-black">{ clockTime( now ) }</span>
                </p>

                {/* Figma `Layout / TaskDescription`: top 163, 487 wide, right edge 1823 */}
                <div className="absolute top-[15.1dvh] right-[5vw] w-[25.4vw]">
                    <OnAirTaskHeading {...heading}/>
                </div>

                {/* Figma `TIMEMANAGEMENT`: heading 367, start / end line 437, clock 473–540, select 573–634 */}
                <section aria-label="時間管理" className="absolute top-[34dvh] right-[5vw] flex w-[24.9vw] flex-col items-end text-white">

                    <div className="flex h-[3.5dvh] items-center gap-3">
                        { phasePill && (
                            <span role="status" className="rounded-full border border-warning/70 bg-warning/10 px-3 py-1 text-[clamp(.65rem,.73vw,.875rem)] leading-none font-bold whitespace-nowrap text-warning" suppressHydrationWarning>{phasePill}</span>
                        ) }
                        { busy && <Spinner className="size-4" aria-label="保存中"/> }
                        <h2 className="text-[clamp(1.1rem,1.25vw,1.5rem)] leading-none font-medium">時間管理</h2>
                    </div>

                    <p className="mt-[2.1dvh] flex h-[1.85dvh] items-center gap-x-[1.2vw] text-[clamp(.7rem,.83vw,1rem)] leading-none font-extralight" suppressHydrationWarning>
                        <span>開始時間：{ clockTime( startedMs ) }</span>
                        <span>予定終了時間：{ goalMs <= 0 ? "—" : goalReached ? "目標達成" : clockTime( plannedEndMs! ) }</span>
                    </p>

                    <p className="mt-[2.3dvh] flex h-[6.2dvh] items-baseline justify-end gap-[.6vw] leading-none" suppressHydrationWarning aria-label={`タスクの経過時間 ${formatClock( view.liveFocusMs )}${ goalMs > 0 ? `、目標 ${formatClock( goalMs )}` : "" }`}>
                        { goalMs > 0 && <>
                            <span className="text-[clamp(1rem,1.25vw,1.5rem)] font-extralight">{ formatClock( goalMs ) }</span>
                            <span className="text-[clamp(1.5rem,2.5vw,3rem)] font-light">/</span>
                        </> }
                        <span className={cn( "text-[clamp(3rem,5vw,6rem)] leading-[6.2dvh] font-bold text-teal tabular-nums", timer.phase !== "work" && "opacity-50" )}>{ formatClock( view.liveFocusMs ) }</span>
                    </p>

                    <p className="mt-[.55dvh] flex h-[1.85dvh] items-center gap-2 text-[clamp(.7rem,.83vw,1rem)] leading-none text-white/70" suppressHydrationWarning>
                        { timer.phase === "paused" && timer.pauseReason && <span className="max-w-[16rem] truncate">理由: {timer.pauseReason}</span> }
                        { sessionLine }
                        { timer.mode === "pomodoro" && (
                            <span className="ml-1 flex gap-1" aria-label={`長い休憩まで ${view.cycle}/4`}>
                                { [ 0, 1, 2, 3 ].map( i => <span key={i} className={cn( "size-2 rounded-full", i < view.cycle ? "bg-teal" : "bg-white/20" )}/> ) }
                            </span>
                        ) }
                    </p>

                    <div className="mt-[.65dvh] w-full">
                        { canChangeTimer
                            ? select
                            : (
                                <Tooltip>
                                    <TooltipTrigger render={<div className="w-full"/>}>{select}</TooltipTrigger>
                                    <TooltipContent>タイマーの変更は休憩中だけできます</TooltipContent>
                                </Tooltip>
                            ) }
                    </div>

                    { view.suggestBreak && (
                        <div role="status" className="mt-[1.2dvh] flex w-full items-center justify-between gap-3 border border-teal/60 bg-surface-subtle px-3 py-2">
                            <p className="text-[clamp(.7rem,.8vw,.95rem)]">フロータイム：そろそろ10分休憩しませんか？</p>
                            <span className="flex shrink-0 gap-2">
                                <button type="button" disabled={disabled} onClick={ () => void act( { type: "snooze_suggestion" } ) } className="h-8 cursor-pointer bg-dark px-3 text-xs font-semibold outline-none hover:bg-deep focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40">あとで</button>
                                <button type="button" disabled={disabled} onClick={ () => void act( { type: "take_suggested_break" } ) } className="h-8 cursor-pointer bg-teal px-3 text-xs font-semibold outline-none hover:bg-teal/85 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40">休憩する</button>
                            </span>
                        </div>
                    ) }

                </section>

                {/* Figma `TOOLS` (heading 678–716), `MiniTools / ShortcutSlotsBar` (737) and `Row / Content1` (861–917, 448 wide) */}
                <section aria-label="ツール・ショートカット" className="absolute top-[62.8dvh] right-[5vw] flex w-[24.9vw] flex-col items-end">

                    <h2 className="flex h-[3.5dvh] items-center text-[clamp(1.1rem,1.25vw,1.5rem)] leading-none font-medium text-white">ツール・ショートカット</h2>

                    <div className="mt-[1.95dvh]">
                        <ShortcutSlotsBar disabled={locked || ended} materialsCount={materialsCount} onOpenMaterials={ () => setMaterialsOpen( true ) }/>
                    </div>

                    <div className="mt-[3.33dvh] grid w-[23.33vw] grid-cols-2 gap-[1.35vw]">
                        <button type="button" disabled={disabled || locked} onClick={ () => void act( { type: "take_break" } ) } className={DARK_BUTTON}>休憩する</button>
                        <button type="button" disabled={disabled || locked} onClick={complete} className={`${BUTTON} cursor-pointer bg-teal hover:bg-teal/85`}>完成</button>
                    </div>

                </section>

            </TrapeziumPanel>

            {/* ---- left: the character ---- */}
            <section aria-label="キャラクター" className="absolute inset-y-0 left-(--nav-gutter) flex w-[min(44vw,calc(56.15vw-var(--nav-gutter)))] flex-col items-center justify-center gap-[1.4dvh] pr-[2vw]">

                <OnAirCharacter project={project} className="h-[48dvh] w-[min(44vw,70dvh)]"/>

                <h2 className="text-center text-[clamp(1.75rem,3.33vw,4rem)] leading-tight font-normal text-white">
                    {characterName} ー <span className="font-black text-teal">{givenName}</span>
                </h2>

                <div className="flex w-[min(25vw,48dvh)] items-center gap-[1vw]">
                    <span className="text-[clamp(1.1rem,1.67vw,2rem)] text-white">Lv.{level}</span>
                    <div role="progressbar" aria-label="経験値" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round( xpProgress * 100 )} className="h-[clamp(.75rem,1.7dvh,1.125rem)] flex-1 overflow-hidden rounded-full bg-white">
                        <div className="h-full rounded-full bg-teal" style={{ width: `${Math.round( xpProgress * 100 )}%` }}/>
                    </div>
                </div>

                <div className="flex w-[min(34vw,64dvh)] items-center gap-[1vw]">

                    { streak && <DashboardFlameBadge streak={streak} dailyStreak={dailyStreak}/> }

                    { working
                        ? <button type="button" disabled={disabled} onClick={ () => setDialog( "pause" ) } className={cn( DARK_BUTTON, "flex-[333]" )}>一時停止</button>
                        : <button type="button" disabled={disabled || timer.phase === "awaiting"} onClick={resume} className={cn( BUTTON, "flex-[333] cursor-pointer bg-teal hover:bg-teal/85" )}>{ starterNeedsSwitch ? "タイマーを選んで再開" : "作業に戻る" }</button> }

                    <button type="button" disabled={disabled} onClick={ () => setDialog( "abandon" ) } className={cn( BUTTON, "flex-[204] cursor-pointer bg-destructive hover:bg-destructive/85" )}>諦める</button>

                </div>

            </section>

            <OnAirMaterialsSheet open={materialsOpen} onOpenChange={setMaterialsOpen} project_id={task.project_id} node_id={nodeId} initialMaterials={linkedMaterials} onCount={onMaterialsCount}/>

            <PauseReasonDialog
                open={dialog === "pause"}
                busy={busy}
                onCancel={ () => setDialog( null ) }
                onConfirm={ async reason => { if( await act( { type: "pause", reason } ) ) setDialog( null ); } }
            />

            <AbandonDialog open={dialog === "abandon"} busy={disabled} onCancel={ () => setDialog( null ) } onConfirm={abandon}/>

            <TimerChangeDialog open={dialog === "change"} state={timer} initial={changeInitial} busy={busy} onCancel={ () => setDialog( null ) } onConfirm={changeTimer}/>

            <BreakOfferDialog
                open={timer.phase === "awaiting" && !ended}
                kind={timer.awaitingKind}
                busy={busy}
                onAccept={ () => act( { type: "accept_break" } ) }
                onSkip={ () => act( { type: "skip_break" } ) }
            />

            <BreakEndDialog
                open={view.breakOver && !breakEndDismissed && dialog === null && !ended}
                busy={busy}
                needsSwitch={starterNeedsSwitch}
                onResume={ () => act( { type: "end_break" } ) }
                onChangeTimer={ () => { setBreakEndDismissed( true ); openChange( null ); } }
                onLater={ () => setBreakEndDismissed( true ) }
            />

            <StarterCheckDialog
                open={view.starterCheck && dialog === null && !ended}
                busy={busy}
                onSwitch={changeTimer}
                onBreak={ () => act( { type: "take_break" } ) }
                onAbandon={ () => setDialog( "abandon" ) }
            />

        </ProjectScene>

    )
}

export default OnAirScreen
