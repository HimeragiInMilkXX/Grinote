"use client"

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { FREE_TIMER_CHANGES, TIMER_CONFIG, timerModeLabel } from "@/lib/timer/config";
import type { TimerChoice, TimerMode, TimerState } from "@/lib/timer/types";
import { useEffect, useState } from "react";
import TimerPicker from "./timer-picker";
import { Spinner } from "@/components/ui/spinner";

const MIN = 60_000;

const defaultFlow = (): TimerChoice => ( { mode: "flowtime", config: { flowSuggestMin: TIMER_CONFIG.flowtime.defaultSuggestMin } } );

/** 一時停止: optional reason (recorded with the pause). Figma `Dialog / Timer / PauseReason`. */
export function PauseReasonDialog( { open, onCancel, onConfirm, busy }: { open: boolean; onCancel: () => void; onConfirm: ( reason: string | null ) => void; busy: boolean } ) {

    const [ reason, setReason ] = useState( "" );
    useEffect( () => { if( open ) setReason( "" ); }, [ open ] );

    return (
        <Dialog open={open} onOpenChange={ o => { if( !o ) onCancel(); } }>
            <DialogContent className="sm:max-w-[32.5rem]">
                <DialogHeader>
                    <DialogTitle>一時停止</DialogTitle>
                    <DialogDescription className="leading-normal text-white/85">
                        急な用事など、作業を中断するときに使います。<br/>
                        一時停止は休憩には数えず、集中時間にも休憩時間にも入りません。
                    </DialogDescription>
                </DialogHeader>
                <label htmlFor="pause-reason" className="text-xs font-medium text-white">理由（任意・記録に残ります）</label>
                <Textarea
                    id="pause-reason"
                    value={reason}
                    onChange={ e => setReason( e.target.value.slice( 0, TIMER_CONFIG.pauseReasonMaxLength ) ) }
                    placeholder="例: 電話がかかってきた"
                    rows={3}
                />
                <DialogFooter>
                    { busy && <Spinner className="self-center" aria-label="保存中"/> }
                    <Button size="modal" variant="secondary" onClick={ () => onConfirm( null ) } disabled={busy}>理由なしで一時停止</Button>
                    <Button size="modal" onClick={ () => onConfirm( reason.trim() || null ) } disabled={busy || !reason.trim()}>理由を記録して一時停止</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}

/** A countdown session ended: take the scheduled break or skip it. Figma `Dialog / Timer / SessionComplete` (no ✕: a choice is needed). */
export function BreakOfferDialog( { open, kind, onAccept, onSkip, busy }: { open: boolean; kind: TimerState[ "awaitingKind" ]; onAccept: () => void; onSkip: () => void; busy: boolean } ) {

    const minutes = kind === "long" ? TIMER_CONFIG.pomodoro.longBreakMs / MIN : kind === "deep" ? TIMER_CONFIG.deep.breakMs / MIN : TIMER_CONFIG.pomodoro.shortBreakMs / MIN;

    return (
        <Dialog open={open} disablePointerDismissal>
            <DialogContent showCloseButton={false} className="sm:max-w-[31.25rem]">
                <DialogHeader>
                    <DialogTitle>セッション終了！{ kind === "long" ? "長い休憩の時間です" : kind === "deep" ? "休憩しますか？" : "" }</DialogTitle>
                    <DialogDescription className="leading-normal text-white/85">
                        { kind === "long"
                            ? <>{TIMER_CONFIG.pomodoro.longBreakEvery}セッション達成しました。{minutes}分の長い休憩に入ります。スキップして次のセッションに進むこともできます</>
                            : kind === "deep"
                                ? <>{TIMER_CONFIG.deep.workMs / MIN}分の集中を終えました。{minutes}分の休憩に入ります。スキップするとこのセッションは完了として数えます</>
                                : <>{minutes}分の休憩に入ります<br/>スキップすると、このセッションは完了として数え、次のセッションをすぐに始めます</> }
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    { busy && <Spinner className="self-center" aria-label="保存中"/> }
                    <Button size="modal" variant="secondary" onClick={onSkip} disabled={busy}>スキップして続ける</Button>
                    <Button size="modal" onClick={onAccept} disabled={busy}>{minutes}分休憩する</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}

/** A scheduled break countdown ended. Figma `Dialog / Timer / BreakComplete` (✕ = あとで). */
export function BreakEndDialog( { open, onResume, onChangeTimer, onLater, busy, needsSwitch }: { open: boolean; onResume: () => void; onChangeTimer: () => void; onLater: () => void; busy: boolean; needsSwitch: boolean } ) {

    return (
        <Dialog open={open} onOpenChange={ o => { if( !o ) onLater(); } }>
            <DialogContent className="sm:max-w-[31.25rem]">
                <DialogHeader>
                    <DialogTitle>休憩終了</DialogTitle>
                    <DialogDescription className="leading-normal text-white/85">
                        { needsSwitch
                            ? "次のセッションを始めましょう。10分スターターから続けるにはタイマーを変更してください"
                            : <>次のセッションを始めましょう<br/>このまま休憩を続けると、超えた時間も休憩として記録されます</> }
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    { busy && <Spinner className="self-center" aria-label="保存中"/> }
                    { needsSwitch
                        ? <Button size="modal" onClick={onChangeTimer} disabled={busy}>タイマーを変更</Button>
                        : <>
                            <Button size="modal" variant="secondary" onClick={onChangeTimer} disabled={busy}>タイマーを変更</Button>
                            <Button size="modal" onClick={onResume} disabled={busy}>作業を再開</Button>
                        </> }
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}

/** Change the timer during a break (3 free changes, then each change resets the stats). Figma `Dialog / Timer / ChangeTimer`. */
export function TimerChangeDialog( { open, state, initial, onCancel, onConfirm, busy }: { open: boolean; state: TimerState; /** the mode picked in the screen's select */ initial?: TimerChoice | null; onCancel: () => void; onConfirm: ( choice: TimerChoice ) => void; busy: boolean } ) {

    const leavingStarter = state.mode === "starter";
    const fallback: TimerChoice = leavingStarter ? defaultFlow() : { mode: state.mode === "pomodoro" ? "deep" : "pomodoro" };
    const start = initial ?? fallback;
    const [ choice, setChoice ] = useState<TimerChoice>( start );
    useEffect( () => { if( open ) setChoice( start ); }, [ open ] );

    const left = Math.max( 0, FREE_TIMER_CHANGES - state.changesUsed );
    const willReset = !leavingStarter && left === 0;
    const disabled: TimerMode[] = state.mode === "flowtime" ? [] : [ state.mode ];
    const same = choice.mode === state.mode && ( choice.config?.flowSuggestMin ?? null ) === ( state.config.flowSuggestMin ?? null );

    return (
        <Dialog open={open} onOpenChange={ o => { if( !o ) onCancel(); } }>
            <DialogContent className="sm:max-w-[32.5rem]">
                <DialogHeader>
                    <DialogTitle>タイマーを変更</DialogTitle>
                    <DialogDescription className="leading-normal text-white/85">
                        今は「{timerModeLabel( state.mode )}」{ willReset ? `。変更回数（${FREE_TIMER_CHANGES}回）を使い切りました` : <br/> }
                        { leavingStarter
                            ? "10分スターターからの切り替えは変更回数に数えません"
                            : left > 0 ? `無料で変更できるのはあと${left}回です` : "" }
                    </DialogDescription>
                </DialogHeader>
                {
                    willReset && (
                        <p className="rounded-md border border-destructive/65 bg-destructive/14 px-3 py-2.5 text-xs leading-snug text-destructive">
                            変更すると、このタスクの集中時間・休憩・セッションの記録がすべてリセットされます
                        </p>
                    )
                }
                <TimerPicker value={choice} onChange={setChoice} disabledModes={disabled}/>
                <DialogFooter>
                    { busy && <Spinner className="self-center" aria-label="保存中"/> }
                    <Button size="modal" variant="secondary" onClick={onCancel} disabled={busy}>キャンセル</Button>
                    <Button size="modal" variant={ willReset ? "destructive" : "default" } onClick={ () => onConfirm( choice ) } disabled={busy || same}>
                        { willReset ? "リセットして変更" : "変更する" }
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}

type StarterStep = "ask" | "pick";

/** 10-min starter reached its 10 minutes: keep working (switch timer), take a break or stop. Figma `Dialog / Timer / StarterComplete`. */
export function StarterCheckDialog( { open, busy, onSwitch, onBreak, onAbandon }: { open: boolean; busy: boolean; onSwitch: ( choice: TimerChoice ) => void; onBreak: () => void; onAbandon: () => void } ) {

    const [ step, setStep ] = useState<StarterStep>( "ask" );
    const [ choice, setChoice ] = useState<TimerChoice>( defaultFlow() );

    useEffect( () => { if( open ) setStep( "ask" ); }, [ open ] );

    const pick = ( preset: TimerChoice ) => { setChoice( preset ); setStep( "pick" ); };

    return (
        <Dialog open={open} disablePointerDismissal>
            <DialogContent showCloseButton={false} className="sm:max-w-[32.5rem]">
                {
                    step === "ask" && (
                        <>
                            <DialogHeader>
                                <DialogTitle>10分たちました！</DialogTitle>
                                <DialogDescription className="text-white/85">このまま続けますか？（タイマーはカウントアップで進んでいます）</DialogDescription>
                            </DialogHeader>
                            <div className="flex flex-wrap gap-2">
                                <Button size="modal" onClick={ () => pick( defaultFlow() ) } disabled={busy}>続ける</Button>
                                <Button size="modal" variant="secondary" onClick={onBreak} disabled={busy}>休憩する</Button>
                                <Button size="modal" variant="secondary" onClick={ () => pick( { mode: "pomodoro" } ) } disabled={busy}>別のタイマーを試す</Button>
                            </div>
                            <DialogFooter>
                                { busy && <Spinner className="self-center" aria-label="保存中"/> }
                                <Button size="modal" variant="destructive" onClick={onAbandon} disabled={busy}>タスクを諦める</Button>
                            </DialogFooter>
                        </>
                    )
                }
                {
                    step === "pick" && (
                        <>
                            <DialogHeader>
                                <DialogTitle>続けるタイマーを選ぶ</DialogTitle>
                                <DialogDescription className="leading-normal text-white/85">10分スターターからの切り替えは、無料変更回数（{FREE_TIMER_CHANGES}回）に数えません</DialogDescription>
                            </DialogHeader>
                            <TimerPicker value={choice} onChange={setChoice} disabledModes={ [ "starter" ] }/>
                            <DialogFooter>
                                { busy && <Spinner className="self-center" aria-label="保存中"/> }
                                <Button size="modal" variant="secondary" onClick={ () => setStep( "ask" ) } disabled={busy}>戻る</Button>
                                <Button size="modal" onClick={ () => onSwitch( choice ) } disabled={busy || choice.mode === "starter"}>切り替えて続ける</Button>
                            </DialogFooter>
                        </>
                    )
                }
            </DialogContent>
        </Dialog>
    );

}

/** 諦める confirmation. Figma `Dialog / Timer / AbandonAndFinishConfirm` (only the abandon part is drawn; 完成 has no confirmation). */
export function AbandonDialog( { open, onCancel, onConfirm, busy }: { open: boolean; onCancel: () => void; onConfirm: () => void; busy: boolean } ) {

    return (
        <Dialog open={open} onOpenChange={ o => { if( !o ) onCancel(); } }>
            <DialogContent className="sm:max-w-[32.5rem]">
                <DialogHeader>
                    <DialogTitle className="text-destructive">このタスクを諦めますか？</DialogTitle>
                    <DialogDescription className="leading-normal text-white/85">タイマーを止めて、このタスクの記録を終了します。XPはもらえず、連続タスクボーナスもリセットされます</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    { busy && <Spinner className="self-center" aria-label="保存中"/> }
                    <Button size="modal" variant="secondary" onClick={onCancel} disabled={busy}>作業を続ける</Button>
                    <Button size="modal" variant="destructive" onClick={onConfirm} disabled={busy}>諦める</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}
