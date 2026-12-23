"use client"

import { getTimerSuggestion, startTask } from "@/app/project/[projectId]/(ready)/onair/serverActions";
import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import { appMenuHiddenAtom } from "@/components/navigation/app-menu";
import HideProjectNav from "@/components/navigation/hide-project-nav";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TIMER_CONFIG, TIMER_MODE_INFO } from "@/lib/timer/config";
import { suggestionToChoice, taskMinutes, type TimerSuggestion } from "@/lib/timer/suggest";
import { TIMER_MODES, type TimerChoice, type TimerMode } from "@/lib/timer/types";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { formatMinutes } from "@/components/project/journey/format";
import type { Task } from "@/types/flow";
import { cn } from "@/lib/utils";
import { useSetAtom } from "jotai";
import { Bot, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FlowMinutes, loadLastTimerChoice, saveLastTimerChoice, TimerModeDetails } from "./timer-picker";
import { requestTimerNotificationPermission } from "./timer-notify";

interface Props {
    projectId: string;
    nodeId: string;
    task: Task;
}

const BUTTON = "inline-flex h-[clamp(2.75rem,5.2dvh,3.5rem)] min-w-[clamp(8rem,10.9vw,13.0625rem)] cursor-pointer items-center justify-center px-4 text-[clamp(1rem,1.25vw,1.5rem)] font-medium text-white outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

/** A labelled line of the task details (Figma `INPUT`: small label, value, underline). */
function Field( { label, children, tall }: { label: string; children: React.ReactNode; tall?: boolean } ) {

    return (
        <div className={cn( "flex flex-col items-end border-b border-deep pb-2 text-right", tall && "min-h-[8dvh]" )}>
            <span className="text-[clamp(.8rem,.83vw,1rem)] font-medium text-white">{label}</span>
            <span className="text-[clamp(.95rem,1.04vw,1.25rem)] leading-snug font-medium break-words whitespace-pre-wrap text-white">{children}</span>
        </div>
    );

}

/** Figma `Card / TimerOption`: name, pattern, intro, the AI tag when it is the suggested timer, and 詳細. */
export function TimerOptionCard( { mode, selected, suggested, reason, onSelect, onDetails }: { mode: TimerMode; selected: boolean; suggested: boolean; reason?: string; onSelect: () => void; onDetails: () => void } ) {

    const info = TIMER_MODE_INFO[ mode ];

    return (
        <div className={cn( "flex min-h-0 flex-col gap-[1.1dvh] rounded-lg border bg-white/4 p-[clamp(.9rem,1.35vw,1.6rem)] transition-colors", selected ? "border-[3px] border-teal/60" : "border-[#d8a7c2]/27 hover:bg-white/8" )}>

            <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className="flex min-h-0 flex-1 cursor-pointer flex-col items-start gap-[1.1dvh] text-left text-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                <span className="text-[clamp(1rem,1.1vw,1.3rem)] leading-tight font-medium">{info.label}</span>
                <span className="text-[clamp(.7rem,.78vw,.95rem)] font-medium text-teal">{info.pattern}</span>
                <span className="line-clamp-3 text-[clamp(.75rem,.83vw,1rem)] leading-snug">{info.intro}</span>
            </button>

            <p className={cn( "flex min-h-[1.4rem] items-center justify-center gap-2 text-[clamp(.75rem,.83vw,1rem)] font-medium text-[#72f3d4]", !suggested && "invisible" )} title={reason}>
                <Bot className="size-5 shrink-0"/> AI推奨のタイマー
            </p>

            <button type="button" onClick={onDetails} className="h-[clamp(1.6rem,2.55dvh,1.9rem)] w-full cursor-pointer bg-dark text-[clamp(.75rem,.83vw,1rem)] font-medium text-white outline-none transition-colors hover:bg-deep focus-visible:ring-3 focus-visible:ring-ring/50">詳細</button>

        </div>
    );

}

/** Step between the tree's スタート and the on-air timer (Figma `OnAir / SelectTimer`): pick a timer, then start. */
const TimerStartPanel = ( { projectId, nodeId, task }: Props ) => {

    const [ choice, setChoice ] = useState<TimerChoice>( { mode: "pomodoro" } );
    const [ busy, setBusy ] = useState( false );
    const [ suggestion, setSuggestion ] = useState<TimerSuggestion | null>( null );
    const [ loadingSuggestion, setLoadingSuggestion ] = useState( true );
    const [ details, setDetails ] = useState<TimerMode | null>( null );
    // the user's own pick always wins over a suggestion that arrives later
    const pickedByUser = useRef( false );
    const requested = useRef( false );

    // the ✕ takes the menu's corner (Figma has no hamburger here)
    const setAppMenuHidden = useSetAtom( appMenuHiddenAtom );
    useEffect( () => {
        setAppMenuHidden( true );
        return () => setAppMenuHidden( false );
    }, [ setAppMenuHidden ] );

    useEffect( () => {
        const last = loadLastTimerChoice();
        if( last ) setChoice( last );
    }, [] );

    // first visit: the model suggests (and the server saves it); later visits read the saved one
    useEffect( () => {
        if( requested.current ) return;
        requested.current = true;
        getTimerSuggestion( projectId, nodeId )
            .then( s => {
                setSuggestion( s );
                if( s && !pickedByUser.current ) setChoice( suggestionToChoice( s ) );
            } )
            .catch( () => undefined )
            .finally( () => setLoadingSuggestion( false ) );
    }, [ projectId, nodeId ] );

    const pick = ( next: TimerChoice ) => {
        pickedByUser.current = true;
        setChoice( next );
    };

    const flowMin = choice.config?.flowSuggestMin ?? TIMER_CONFIG.flowtime.defaultSuggestMin;

    const select = ( mode: TimerMode ) => pick( mode === "flowtime" ? { mode, config: { flowSuggestMin: flowMin } } : { mode } );

    const start = async () => {
        setBusy( true );
        saveLastTimerChoice( choice );
        requestTimerNotificationPermission();
        const res = await startTask( nodeId, projectId, choice ).catch( e => {
            // redirect() is thrown on success
            if( e && typeof e === "object" && "digest" in e && String( ( e as { digest: unknown } ).digest ).startsWith( "NEXT_REDIRECT" ) ) throw e;
            return { ok: false as const, message: "タスクを開始できませんでした" };
        } );
        if( res && !res.ok ) {
            toast.error( res.message );
            setBusy( false );
        }
    };

    const goalMinutes = taskMinutes( task.time_limit );
    const required = Math.max( 1, Number( task.repetitions_required ) || 1 );
    const remaining = task.isLoop ? Math.max( 0, required - ( Number( task.repetitions_completed ) || 0 ) ) : 1;
    const description = stripTrailingPeriods( task.description?.trim() );
    const detailsInfo = details ? TIMER_MODE_INFO[ details ] : null;

    return (

        <ProjectScene>

            <HideProjectNav/>

            {/* the way back (Figma has no sidebar here) */}
            <Link href={`/project/${projectId}/dashboard`} aria-label="ダッシュボードへ戻る" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
            </Link>
            <Link href={`/project/${projectId}/dashboard`} aria-label="閉じてダッシュボードへ" className="absolute top-[6.4%] right-[3.8%] z-10 text-white outline-none hover:text-white/70 focus-visible:ring-3 focus-visible:ring-ring/50">
                <X className="size-[clamp(1.75rem,2.1vw,2.5rem)]" strokeWidth={2.2}/>
            </Link>
            <Link href={`/project/${projectId}/tree?isInitialEditMode=false`} className="absolute bottom-[5%] left-[4%] z-10 text-[clamp(.85rem,.95vw,1.15rem)] text-white/55 outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50">
                {`< タスク選びへ`}
            </Link>

            {/* the task about to start (Figma `Layout / SelectedTaskDetails`; おおよその報酬 isn't built, see ui-migration.md Q61) */}
            <section aria-label="タスク詳細" className="absolute top-[19dvh] left-[13vw] flex h-[62dvh] w-[30.8vw] flex-col gap-[3.4dvh] overflow-hidden border border-surface-dark bg-surface-panel p-[2.4vw]">
                <h1 className="shrink-0 text-right text-[clamp(1.75rem,2.1vw,2.5rem)] leading-tight font-medium text-white">タスク詳細</h1>
                <div className="flex min-h-0 flex-1 flex-col gap-[2.6dvh] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <Field label="タスクネーム">{task.task_name}</Field>
                    <Field label="説明" tall>{description || "説明はありません"}</Field>
                    <Field label="時間制限">{ goalMinutes > 0 ? formatMinutes( goalMinutes, "0分" ) : "未設定" }</Field>
                    <Field label="残りの回数">{remaining}</Field>
                </div>
            </section>

            <TrapeziumPanel shape="timer" contentClassName="flex flex-col pt-[11dvh] pr-[5vw] pb-[15dvh] pl-[1.5vw]">

                <h2 className="text-right text-[clamp(1.75rem,2.1vw,2.5rem)] leading-tight font-medium text-white">タイマーを選ぶ</h2>

                <p className={cn( "mt-1 min-h-[1.25rem] text-right text-xs text-white/60", loadingSuggestion && "shimmer" )} aria-live="polite">
                    { loadingSuggestion ? "このタスクに合うタイマーを考えています…" : suggestion ? `おすすめ：${suggestion.reason}` : "" }
                </p>

                <div className="mt-[2dvh] grid min-h-0 flex-1 auto-rows-[minmax(12.5rem,1fr)] grid-cols-2 gap-[1.3vw] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="radiogroup" aria-label="タイマー">
                    { TIMER_MODES.map( mode => (
                        <TimerOptionCard
                            key={mode}
                            mode={mode}
                            selected={choice.mode === mode}
                            suggested={suggestion?.mode === mode}
                            reason={suggestion?.mode === mode ? suggestion.reason : undefined}
                            onSelect={ () => select( mode ) }
                            onDetails={ () => setDetails( mode ) }
                        />
                    ) ) }
                </div>

                <div className="mt-[3dvh] flex justify-end gap-[1.35vw]">
                    <Link href={`/project/${projectId}/tree?isInitialEditMode=false`} className={cn( BUTTON, "bg-destructive hover:bg-destructive/85" )}>取消</Link>
                    <button type="button" onClick={start} disabled={busy} className={cn( BUTTON, "bg-teal hover:bg-teal/85" )}>{ busy ? "開始中…" : "スタート" }</button>
                </div>

            </TrapeziumPanel>

            <Dialog open={details !== null} onOpenChange={ o => { if( !o ) setDetails( null ); } }>
                <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>{detailsInfo?.label}</DialogTitle>
                        <DialogDescription className="sr-only">タイマーの詳細</DialogDescription>
                    </DialogHeader>
                    { details && <TimerModeDetails mode={details}/> }
                    { details === "flowtime" && <FlowMinutes value={flowMin} onChange={ min => pick( { mode: "flowtime", config: { flowSuggestMin: min } } ) }/> }
                    <DialogFooter>
                        <Button variant="outline" onClick={ () => setDetails( null ) }>閉じる</Button>
                        <Button onClick={ () => { if( details ) select( details ); setDetails( null ); } }>このタイマーを選ぶ</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </ProjectScene>

    );

};

export default TimerStartPanel;
