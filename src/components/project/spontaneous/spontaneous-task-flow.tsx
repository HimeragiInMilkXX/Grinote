"use client"

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import z from "zod/v4";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertCircle, Undo2, X } from "lucide-react";
import { useSetAtom } from "jotai";
import { checkSpontaneousTask, getSpontaneousTimerSuggestion, startSpontaneousTask, type ClarificationInput, type SpontaneousDraftInput } from "@/app/project/[projectId]/(ready)/spontaneous/serverActions";
import AppBackground, { type Watermark } from "@/components/layout/app-background";
import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import { appMenuHiddenAtom } from "@/components/navigation/app-menu";
import HideProjectNav from "@/components/navigation/hide-project-nav";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DurationField } from "@/components/ui/duration-field";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { FlowMinutes, loadLastTimerChoice, saveLastTimerChoice, TimerModeDetails } from "@/components/project/onair/timer/timer-picker";
import { TimerOptionCard } from "@/components/project/onair/timer/timer-start-panel";
import { requestTimerNotificationPermission } from "@/components/project/onair/timer/timer-notify";
import { formatMinutes } from "@/components/project/journey/format";
import { NO_AUTOFILL } from "@/lib/no-autofill";
import { spontaneousFormSchema, SPONTANEOUS_LIMITS } from "@/lib/spontaneous/schema";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { TIMER_CONFIG, TIMER_MODE_INFO } from "@/lib/timer/config";
import { suggestionToChoice, taskMinutes, type TimerSuggestion } from "@/lib/timer/suggest";
import { TIMER_MODES, type TimerChoice, type TimerMode } from "@/lib/timer/types";
import { errorText } from "@/lib/errors/display";
import { cn } from "@/lib/utils";

type FormInput = z.input<typeof spontaneousFormSchema>;

type Step =
    | { name: "form" }
    | { name: "checking" }
    | { name: "clarify"; round: number; questions: string[]; reason: string }
    | { name: "irrelevant"; reason: string }
    | { name: "timer"; token: string };

const DEFAULT_LIMIT = { hours: 0, minutes: 25, seconds: 0 };

const APPROVAL_WORD: Watermark = { text: "APPROVAL", left: "20.2%", top: "51.5%" };
const SPONTANEOUS_WORD: Watermark = { text: "SPONTANEOUS", left: "34.47%", top: "48.7%" };
const REPORT_WORD: Watermark = { text: "REPORT REPORT", left: "20.2%", top: "51.5%" };

const PILL = "flex h-[clamp(1.9rem,3.15dvh,2.125rem)] cursor-pointer items-center gap-1.5 bg-dark px-2.5 text-[clamp(.75rem,.73vw,.875rem)] font-medium whitespace-nowrap text-white outline-none transition-colors hover:bg-deep focus-visible:ring-3 focus-visible:ring-ring/50";
const ACTION_BTN = "flex h-[clamp(2.75rem,5.2dvh,3.5rem)] min-w-[clamp(9rem,11vw,13.1875rem)] cursor-pointer items-center justify-center px-5 text-[clamp(1rem,1.25vw,1.5rem)] font-bold whitespace-nowrap text-white outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45";

const isRedirect = ( e: unknown ) => !!e && typeof e === "object" && "digest" in e && String( ( e as { digest: unknown } ).digest ).startsWith( "NEXT_REDIRECT" );

/**
 * Figma `Flows / Spontaneous Task` (`2166:4035`, Q136–Q137):
 * `Form` (`2166:4036`) → `Checking` (`2204:9386`) → `Clarify` (`2204:9410`) → `CheckFail` (`2166:4114`)
 * or directly to `SelectTimer` (`2228:7312`, no intermediate `CheckSuccess` screen).
 */
const SpontaneousTaskFlow = ( { projectId, backdropTasks = [] }: { projectId: string; backdropTasks?: string[] } ) => {

    const setAppMenuHidden = useSetAtom( appMenuHiddenAtom );
    useEffect( () => {
        setAppMenuHidden( true );
        return () => setAppMenuHidden( false );
    }, [ setAppMenuHidden ] );

    const [ step, setStep ] = useState<Step>( { name: "form" } );
    const [ useLimit, setUseLimit ] = useState( false );
    const [ answered, setAnswered ] = useState<ClarificationInput[]>( [] );
    const [ answers, setAnswers ] = useState<string[]>( [] );
    const [ checked, setChecked ] = useState<SpontaneousDraftInput | null>( null );
    const [ message, setMessage ] = useState<string | null>( null );

    const form = useForm<FormInput>( {
        resolver: zodResolver( spontaneousFormSchema ),
        defaultValues: { task_name: "", description: "" },
    } );

    const toDraft = ( v: FormInput ): SpontaneousDraftInput => ( {
        task_name: v.task_name,
        description: v.description ?? "",
        ...( useLimit && v.time_limit ? { time_limit: v.time_limit } : {} ),
    } );

    const runCheck = async ( draft: SpontaneousDraftInput, history: ClarificationInput[] ) => {
        setMessage( null );
        setStep( { name: "checking" } );

        const res = await checkSpontaneousTask( projectId, draft, history ).catch( e => ( { ok: false as const, message: errorText( e, "確認できませんでした" ) } ) );

        if( !res.ok ) {
            setMessage( res.message );
            setStep( { name: "form" } );
            return;
        }

        // Skip intermediate CheckSuccess: go straight to SelectTimer (Q136)
        if( res.status === "relevant" ) {
            setChecked( draft );
            setStep( { name: "timer", token: res.token } );
        } else if( res.status === "clarify" ) {
            setAnswers( res.questions.map( () => "" ) );
            setStep( { name: "clarify", round: res.round, questions: res.questions, reason: res.reason } );
        } else {
            setStep( { name: "irrelevant", reason: res.reason } );
        }
    };

    const onSubmit = ( values: FormInput ) => {
        setAnswered( [] );
        void runCheck( toDraft( values ), [] );
    };

    const submitAnswers = () => {
        if( step.name !== "clarify" ) return;
        const next = [ ...answered, ...step.questions.map( ( question, i ) => ( { round: step.round, question, answer: answers[ i ] ?? "" } ) ) ];
        setAnswered( next );
        void runCheck( toDraft( form.getValues() ), next );
    };

    const backToForm = () => {
        setAnswered( [] );
        setChecked( null );
        setMessage( null );
        setStep( { name: "form" } );
    };

    const dashboardHref = `/project/${projectId}/dashboard`;

    if( step.name === "timer" && checked ) {
        return <TimerStep key="timer" projectId={projectId} draft={checked} token={step.token} backdropTasks={backdropTasks} onBack={backToForm}/>;
    }

    if( step.name === "irrelevant" ) {
        return (
            <div key="irrelevant" className="relative isolate h-dvh w-full overflow-hidden bg-plum">
                <HideProjectNav/>
                <AppBackground layers={1} watermarks={[ REPORT_WORD ]}/>

                <Link href={dashboardHref} aria-label="ダッシュボードへ" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
                </Link>

                <nav aria-label="戻る" className="absolute top-[5.6dvh] right-[5vw] z-10 flex gap-[.9vw]">
                    <button type="button" onClick={backToForm} className={PILL}>
                        <Undo2 aria-hidden className="size-4"/>
                        タスク定義へ
                    </button>
                    <Link href={dashboardHref} className={PILL}>
                        <Undo2 aria-hidden className="size-4"/>
                        ダッシュボードへ
                    </Link>
                </nav>

                <section className="absolute inset-y-0 right-[5vw] flex w-[min(45vw,63.9rem)] flex-col items-end justify-center pt-[clamp(4.5rem,9dvh,6rem)] pb-[clamp(2rem,5dvh,4rem)] text-right">
                    <div className="flex w-full flex-col items-end gap-[clamp(1.25rem,3dvh,2rem)]">
                        <header className="flex w-full flex-col items-end gap-4 text-right font-medium text-white">
                            <h1 className="text-[clamp(1.85rem,2.5vw,3rem)] leading-tight">AI分析レポート</h1>
                            <p className="max-w-[47.375rem] text-[clamp(.9rem,1.04vw,1.25rem)] leading-[1.648]">
                                AIは、このタスクがプロジェクトの最終目標につながるとは判断できませんでした
                                <br/>
                                目標とのつながりが伝わるように、名前や説明を書き直してもう一度確認できます
                            </p>
                        </header>

                        <div className="flex items-center justify-end gap-4">
                            <AlertCircle aria-hidden className="size-[clamp(2rem,2.15vw,2.5625rem)] shrink-0 text-white" strokeWidth={2}/>
                            <h2 className="text-[clamp(1.75rem,2.5vw,3rem)] leading-tight font-semibold text-white">このタスクは始められません</h2>
                        </div>

                        <div className="w-full max-w-[62rem] bg-field/27 px-6 py-5 text-right">
                            <p className="whitespace-pre-wrap text-[clamp(1rem,1.25vw,1.5rem)] leading-relaxed font-medium text-white/90 wrap-anywhere">
                                {stripTrailingPeriods( step.reason )}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-[clamp(1rem,1.35vw,1.625rem)] pt-2">
                            <Link href={dashboardHref} className={cn( ACTION_BTN, "bg-deep hover:bg-dark" )}>戻る</Link>
                            <button type="button" onClick={backToForm} className={cn( ACTION_BTN, "bg-teal hover:bg-teal/85" )}>修正する</button>
                        </div>
                    </div>
                </section>
            </div>
        );
    }

    if( step.name === "checking" ) {
        return (
            <div key="checking" className="relative isolate h-dvh w-full overflow-hidden bg-plum">
                <HideProjectNav/>
                <AppBackground layers={2} watermarks={[ APPROVAL_WORD, SPONTANEOUS_WORD ]}/>

                <Link href={dashboardHref} aria-label="ダッシュボードへ" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
                </Link>

                <nav aria-label="戻る" className="absolute top-[5.6dvh] right-[5vw] z-10">
                    <Link href={dashboardHref} className={PILL}>
                        <Undo2 aria-hidden className="size-4"/>
                        ダッシュボードへ
                    </Link>
                </nav>

                <section className="absolute inset-y-0 right-[8vw] flex w-[min(45vw,42.5rem)] items-center justify-center">
                    <div
                        aria-live="polite"
                        className="flex h-[260px] w-full flex-col items-center justify-center gap-[18px] rounded-[10px] border border-white/14 bg-dark p-12 text-center"
                    >
                        <Spinner className="size-12 text-teal"/>
                        <p className="text-xl font-bold text-white">AIがプロジェクトの目標との関連を確認しています…</p>
                        <p className="text-[13px] text-white/55">タスク内容と進行中のフェーズ目標を照合しています。数秒お待ちください</p>
                    </div>
                </section>
            </div>
        );
    }

    if( step.name === "clarify" ) {
        return (
            <div key="clarify" className="relative isolate h-dvh w-full overflow-hidden bg-plum">
                <HideProjectNav/>
                <AppBackground layers={2} watermarks={[ APPROVAL_WORD, SPONTANEOUS_WORD ]}/>

                <Link href={dashboardHref} aria-label="ダッシュボードへ" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
                </Link>

                <nav aria-label="戻る" className="absolute top-[5.6dvh] right-[5vw] z-10">
                    <Link href={dashboardHref} className={PILL}>
                        <Undo2 aria-hidden className="size-4"/>
                        ダッシュボードへ
                    </Link>
                </nav>

                <section className="absolute inset-y-0 right-[5vw] flex w-[min(45vw,44.875rem)] flex-col items-end justify-center pt-[clamp(4.5rem,9dvh,6rem)] pb-[clamp(2.5rem,6dvh,4.5rem)] text-right">
                    <div className="flex max-h-full w-full flex-col items-end gap-[clamp(1.25rem,3dvh,2.5rem)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        <header className="flex w-full flex-col items-end gap-4 font-medium text-white">
                            <h1 className="text-[clamp(1.85rem,2.5vw,3rem)] leading-tight">もう少し教えてください（{step.round}/2）</h1>
                            <p className="text-[clamp(.9rem,1.04vw,1.25rem)] leading-relaxed text-white/85">
                                目標との関連を判断するために、AIが質問しています（{step.round}/2）
                                <br/>
                                わかる範囲で書いてください
                            </p>
                            { step.reason && <p className="text-xs text-white/60 wrap-anywhere">{stripTrailingPeriods( step.reason )}</p> }
                        </header>

                        <div className="flex w-full flex-col gap-[clamp(1.25rem,3dvh,2.5rem)]">
                            { step.questions.map( ( q, i ) => (
                                <div key={i} className="flex w-full flex-col items-end gap-3">
                                    <label htmlFor={`spontaneous-answer-${i}`} className="text-[clamp(1.05rem,1.25vw,1.5rem)] leading-snug font-medium text-white wrap-anywhere">
                                        {i + 1}. {stripTrailingPeriods( q )}
                                    </label>
                                    <textarea
                                        id={`spontaneous-answer-${i}`}
                                        value={answers[ i ] ?? ""}
                                        maxLength={500}
                                        placeholder="わかる範囲で書いてください"
                                        onChange={e => setAnswers( a => a.map( ( x, j ) => j === i ? e.target.value : x ) )}
                                        className="h-32 w-full resize-none rounded-none border-0 bg-field/27 p-4 text-right text-base text-white placeholder:text-white/45 outline-none focus-visible:ring-1 focus-visible:ring-teal"
                                        {...NO_AUTOFILL}
                                    />
                                </div>
                            ) ) }
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-[clamp(1rem,1.25vw,1.5rem)] pt-1">
                            <button type="button" onClick={backToForm} className={cn( ACTION_BTN, "min-w-[15.5rem] bg-deep hover:bg-dark" )}>内容を編集する</button>
                            <button type="button" onClick={submitAnswers} className={cn( ACTION_BTN, "min-w-[14rem] bg-teal hover:bg-teal/85" )}>回答して確認する</button>
                        </div>
                    </div>
                </section>
            </div>
        );
    }

    // Form step (`2166:4036`)
    return (
        <div key="form" className="relative isolate h-dvh w-full overflow-hidden bg-plum">
            <HideProjectNav/>
            <AppBackground layers={2} watermarks={[ APPROVAL_WORD, SPONTANEOUS_WORD ]}/>

            <Link href={dashboardHref} aria-label="ダッシュボードへ" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
            </Link>

            <nav aria-label="戻る" className="absolute top-[5.6dvh] right-[5vw] z-10">
                <Link href={dashboardHref} className={PILL}>
                    <Undo2 aria-hidden className="size-4"/>
                    ダッシュボードへ
                </Link>
            </nav>

            <section className="absolute inset-y-0 right-[5vw] flex w-[min(45vw,44.9375rem)] flex-col items-end justify-center pt-[clamp(4rem,8dvh,5.5rem)] pb-[clamp(2rem,5dvh,3.5rem)] text-right">
                <form id="spontaneous-form" onSubmit={form.handleSubmit( onSubmit )} className="flex max-h-full w-full flex-col items-end gap-[clamp(.9rem,2dvh,1.75rem)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <header className="flex w-full flex-col items-end gap-[clamp(.4rem,1dvh,.9rem)] font-medium text-white">
                        <h1 className="text-[clamp(1.6rem,2.3vw,2.75rem)] leading-tight">単発タスクを始める</h1>
                        <p className="text-[clamp(.82rem,.96vw,1.15rem)] leading-relaxed">
                            今日の予定はおわりました。ツリーにないタスクを、その場で決めて取り組めます。始める前に、プロジェクトの目標につながるかをAIが確認します
                        </p>
                    </header>

                    <div className="flex w-full flex-col items-end gap-[clamp(.85rem,1.9dvh,1.5rem)]">
                        <Controller name="task_name" control={form.control} render={( { field, fieldState } ) => (
                            <div className="flex w-full flex-col items-end gap-2">
                                <label htmlFor="spontaneous-name" className="text-[clamp(1rem,1.15vw,1.4rem)] font-bold text-white">タスクネーム</label>
                                <input
                                    {...field}
                                    id="spontaneous-name"
                                    maxLength={SPONTANEOUS_LIMITS.nameMax}
                                    aria-invalid={fieldState.invalid}
                                    placeholder="今からやることを一言で"
                                    className="h-[42px] w-full rounded-none border-0 bg-field/27 px-4 text-right text-base font-medium text-white placeholder:text-white/45 outline-none focus-visible:ring-1 focus-visible:ring-teal"
                                    {...NO_AUTOFILL}
                                />
                                { fieldState.invalid && <FieldError errors={[ fieldState.error ]} className="text-right text-xs text-destructive"/> }
                            </div>
                        )}/>

                        <Controller name="description" control={form.control} render={( { field, fieldState } ) => (
                            <div className="flex w-full flex-col items-end gap-2">
                                <label htmlFor="spontaneous-description" className="text-[clamp(1rem,1.15vw,1.4rem)] font-bold text-white">説明（任意）</label>
                                <p className="text-xs text-white/60">何をするのか、どう目標につながるのかを書くと、確認がスムーズです</p>
                                <textarea
                                    {...field}
                                    value={field.value ?? ""}
                                    id="spontaneous-description"
                                    maxLength={SPONTANEOUS_LIMITS.descriptionMax}
                                    aria-invalid={fieldState.invalid}
                                    placeholder="例：Cross+1の15秒先読みを20回連続で練習し、F2Lへの移行ロスを減らす"
                                    className="h-[clamp(5.25rem,10.5dvh,7.25rem)] w-full resize-none rounded-none border-0 bg-field/27 px-4 py-2.5 text-right text-base font-medium text-white placeholder:text-white/45 outline-none focus-visible:ring-1 focus-visible:ring-teal"
                                    {...NO_AUTOFILL}
                                />
                                { fieldState.invalid && <FieldError errors={[ fieldState.error ]} className="text-right text-xs text-destructive"/> }
                            </div>
                        )}/>

                        <Controller name="time_limit" control={form.control} render={( { field, fieldState } ) => (
                            <div className="flex w-full flex-col items-end gap-2">
                                <div className="flex items-center justify-end gap-3">
                                    <Checkbox
                                        id="spontaneous-use-limit"
                                        checked={useLimit}
                                        className="size-6 rounded-[4px] border-white/65 bg-transparent data-checked:border-teal data-checked:bg-teal data-unchecked:bg-transparent"
                                        onCheckedChange={v => {
                                            const on = v === true;
                                            setUseLimit( on );
                                            form.setValue( "time_limit", on ? ( form.getValues( "time_limit" ) ?? DEFAULT_LIMIT ) : undefined, { shouldValidate: true } );
                                        }}
                                    />
                                    <label htmlFor="spontaneous-use-limit" className="cursor-pointer text-[clamp(1rem,1.15vw,1.4rem)] font-bold text-white">時間制限を決める</label>
                                </div>
                                <p className="text-xs text-white/60">*決めないなら無制限（2分〜10時間）。参考値なので実際は柔軟にやりましょう</p>
                                { useLimit && (
                                    <div className="flex w-full justify-end bg-field/27 px-3 py-1.5">
                                        <DurationField id="spontaneous-time-limit" value={field.value} onChange={field.onChange} maxHours={10} aria-invalid={fieldState.invalid}/>
                                    </div>
                                ) }
                                { fieldState.invalid && <FieldError errors={[ fieldState.error ]} className="text-right text-xs text-destructive"/> }
                            </div>
                        )}/>
                    </div>

                    { message && <p role="alert" className="text-right text-xs text-destructive">{message}</p> }

                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-[clamp(1rem,1.35vw,1.625rem)] pt-1">
                        <Link href={dashboardHref} className={cn( ACTION_BTN, "bg-deep hover:bg-dark" )}>戻る</Link>
                        <button type="submit" disabled={form.formState.isSubmitting} className={cn( ACTION_BTN, "bg-teal hover:bg-teal/85" )}>開始</button>
                    </div>
                </form>
            </section>
        </div>
    );

};

/** A labelled line of the task details card (`2228:8819`). */
function DetailField( { label, children, tall }: { label: string; children: React.ReactNode; tall?: boolean } ) {
    return (
        <div className={cn( "flex flex-col items-end border-b border-deep pb-2.5 text-right", tall && "min-h-[6rem]" )}>
            <span className="text-base font-medium text-white">{label}</span>
            <span className="mt-1 whitespace-pre-wrap text-[clamp(.95rem,1.04vw,1.25rem)] font-medium text-white/95 wrap-anywhere">{children}</span>
        </div>
    );
}

/**
 * Figma `Page / Project / Spontaneous / SelectTimer` (`2228:7312`, Q137):
 * Reuses `TimerOptionCard` + `TimerModeDetails` + `FlowMinutes` from Slice 6, shows the subtle task-tree backdrop
 * behind the left details card, the amber `単発タスク` badge, `< 単発タスクへ`, red `取消`, and teal `このタイマーで開始`.
 */
const TimerStep = ( { projectId, draft, token, backdropTasks, onBack }: {
    projectId: string;
    draft: SpontaneousDraftInput;
    token: string;
    backdropTasks: string[];
    onBack: () => void;
} ) => {

    const [ choice, setChoice ] = useState<TimerChoice>( { mode: "pomodoro" } );
    const [ busy, setBusy ] = useState( false );
    const [ suggestion, setSuggestion ] = useState<TimerSuggestion | null>( null );
    const [ loadingSuggestion, setLoadingSuggestion ] = useState( true );
    const [ details, setDetails ] = useState<TimerMode | null>( null );
    const pickedByUser = useRef( false );
    const requested = useRef( false );

    useEffect( () => {
        const last = loadLastTimerChoice();
        if( last ) setChoice( last );
    }, [] );

    useEffect( () => {
        if( requested.current ) return;
        requested.current = true;
        getSpontaneousTimerSuggestion( projectId, draft )
            .then( s => {
                setSuggestion( s );
                if( s && !pickedByUser.current ) setChoice( suggestionToChoice( s ) );
            } )
            .catch( () => undefined )
            .finally( () => setLoadingSuggestion( false ) );
    }, [ projectId, draft ] );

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
        const res = await startSpontaneousTask( projectId, draft, token, choice ).catch( e => {
            if( isRedirect( e ) ) throw e;
            return { ok: false as const, message: "単発タスクを開始できませんでした" };
        } );
        if( res && !res.ok ) {
            toast.error( res.message );
            setBusy( false );
        }
    };

    const goalMinutes = draft.time_limit ? taskMinutes( draft.time_limit ) : 0;
    const description = stripTrailingPeriods( draft.description?.trim() );
    const detailsInfo = details ? TIMER_MODE_INFO[ details ] : null;

    return (
        <ProjectScene>
            <HideProjectNav/>

            {/* Subtle grid & faded task-tree backdrop behind the left details card (`2228:7312`) */}
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-35 [background-image:linear-gradient(to_right,rgb(255_255_255/0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.07)_1px,transparent_1px)] [background-size:20px_20px]"
            />
            <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex w-[54%] flex-col justify-center gap-6 overflow-hidden px-8 opacity-45">
                <div className="ml-[30%] flex h-[110px] w-[260px] items-center justify-center border-2 border-teal bg-dark text-sm font-medium text-white">
                    {draft.task_name}
                </div>
                <div className="grid grid-cols-2 gap-6">
                    { backdropTasks.slice( 0, 4 ).map( ( name, i ) => (
                        <div key={i} className="flex h-[96px] items-center justify-center border-2 border-panel bg-dark px-4 text-center text-sm font-medium text-white/80">
                            <span className="truncate">{name}</span>
                        </div>
                    ) ) }
                </div>
            </div>

            <Link href={`/project/${projectId}/dashboard`} aria-label="ダッシュボードへ戻る" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
            </Link>
            <button type="button" onClick={onBack} aria-label="閉じて単発タスクへ" className="absolute top-[6.4%] right-[3.8%] z-10 cursor-pointer text-white outline-none hover:text-white/70 focus-visible:ring-3 focus-visible:ring-ring/50">
                <X className="size-[clamp(1.75rem,2.1vw,2.5rem)]" strokeWidth={2.2}/>
            </button>
            <button type="button" onClick={onBack} className="absolute bottom-[5%] left-[4%] z-10 cursor-pointer text-[clamp(.85rem,.95vw,1.15rem)] text-white/70 outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50">
                {`< 単発タスクへ`}
            </button>

            {/* Left task details card (no おおよその報酬 per Q137) */}
            <section aria-label="タスク詳細" className="absolute top-[19dvh] left-[13vw] z-10 flex h-[62dvh] w-[30.8vw] flex-col gap-[3.4dvh] overflow-hidden border border-surface-dark bg-surface-panel p-[2.4vw]">
                <h1 className="shrink-0 text-right text-[clamp(1.75rem,2.1vw,2.5rem)] leading-tight font-medium text-white">タスク詳細</h1>
                <div className="flex min-h-0 flex-1 flex-col gap-[2.6dvh] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <DetailField label="タスクネーム">{draft.task_name}</DetailField>
                    <DetailField label="説明" tall>{description || "説明はありません"}</DetailField>
                    <DetailField label="時間制限">{ goalMinutes > 0 ? formatMinutes( goalMinutes, "0分" ) : "未設定" }</DetailField>
                    <DetailField label="残りの回数">1</DetailField>
                </div>
            </section>

            {/* Right diagonal panel reusing `TimerOptionCard` from Slice 6 */}
            <TrapeziumPanel shape="timer" contentClassName="flex flex-col pt-[11dvh] pr-[5vw] pb-[15dvh] pl-[1.5vw]">
                <div className="flex flex-col items-start gap-2">
                    <span className="rounded-full bg-amber px-2.5 py-1 text-xs font-bold text-dark">単発タスク</span>
                    <h2 className="text-[clamp(1.75rem,2.1vw,2.5rem)] leading-tight font-medium text-white">タイマーを選ぶ</h2>
                </div>

                <p className={cn( "mt-1 min-h-[1.25rem] text-xs text-white/60", loadingSuggestion && "shimmer" )} aria-live="polite">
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
                            onSelect={() => select( mode )}
                            onDetails={() => setDetails( mode )}
                        />
                    ) ) }
                </div>

                <div className="mt-[3dvh] flex justify-end gap-[1.35vw]">
                    <button
                        type="button"
                        onClick={onBack}
                        disabled={busy}
                        className="inline-flex h-[clamp(2.75rem,5.2dvh,3.5rem)] min-w-[clamp(8rem,10.9vw,13.0625rem)] cursor-pointer items-center justify-center bg-destructive px-6 text-[clamp(1rem,1.05vw,1.25rem)] font-bold text-white transition-colors hover:bg-destructive/85 disabled:opacity-45"
                    >
                        取消
                    </button>
                    <button
                        type="button"
                        onClick={start}
                        disabled={busy}
                        className="inline-flex h-[clamp(2.75rem,5.2dvh,3.5rem)] min-w-[clamp(10rem,12.5vw,15rem)] cursor-pointer items-center justify-center bg-teal px-6 text-[clamp(.95rem,1vw,1.125rem)] font-bold whitespace-nowrap text-white transition-colors hover:bg-teal/85 disabled:opacity-45"
                    >
                        { busy ? "開始中…" : "このタイマーで開始" }
                    </button>
                </div>
            </TrapeziumPanel>

            <Dialog open={details !== null} onOpenChange={o => { if( !o ) setDetails( null ); }}>
                <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>{detailsInfo?.label}</DialogTitle>
                        <DialogDescription className="sr-only">タイマーの詳細</DialogDescription>
                    </DialogHeader>
                    { details && <TimerModeDetails mode={details}/> }
                    { details === "flowtime" && <FlowMinutes value={flowMin} onChange={min => pick( { mode: "flowtime", config: { flowSuggestMin: min } } )}/> }
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDetails( null )}>閉じる</Button>
                        <Button onClick={() => { if( details ) select( details ); setDetails( null ); }}>このタイマーを選ぶ</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </ProjectScene>
    );

};

export default SpontaneousTaskFlow;
