"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, ChevronLeft, ChevronRight, Info, ShieldCheck, Undo2, X } from "lucide-react";
import { useSetAtom } from "jotai";
import Link from "next/link";
import AppBackground, { type Watermark } from "@/components/layout/app-background";
import { appMenuHiddenAtom } from "@/components/navigation/app-menu";
import HideProjectNav from "@/components/navigation/hide-project-nav";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { approvePhaseTransition, judgePhaseTransition, savePhaseReflection } from "@/app/project/[projectId]/(ready)/roadmap/review/serverActions";
import { JUDGE_CAP } from "@/lib/phases/relevance/config";
import { phaseDraftSchema, phaseHref } from "@/lib/phases/roadmap";
import { phaseReviewChoiceSchema, phaseReviewLabel, readPhaseReflection, reviewReflectionFields, type PhaseReviewChoice } from "@/lib/phases/review";
import type { PhaseJudgement } from "@/lib/phases/transition-judge/schema";
import type { ProjectPhase } from "@/lib/phases/types";
import { NO_AUTOFILL } from "@/lib/no-autofill";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { cn } from "@/lib/utils";
import { EMPTY_PHASE_DRAFT, PhaseFields } from "./phase-fields";
import { usePhaseAssistant } from "./phase-assistant";

const REPORT_WORD: Watermark = { text: "REPORT REPORT", left: "20.2%", top: "51.5%" };
const REVIEW_WORD: Watermark = { text: "PHASE REVIEW", left: "34.47%", top: "48.7%" };

const HELPER_TEXT = [
    "大きな成果でなくても大丈夫。試したこと、気づいたこと、そのときの気持ちなど、体験したことを書いてください",
    "うまくいかなかったこと、迷ったこと、時間がかかったことなど、正直に振り返ってみましょう",
    "次に意識したい工夫や、これから試してみたい練習・進め方を書いてみましょう",
] as const;

const PLACEHOLDER_TEXT = [
    "例：白・黄クロスでのCross+1成功率が8割を超え、F2L中の停止も減ってAo100が11.8秒まで安定しました",
    "例：ラストレイヤーの判断が遅く、持ち替えが増えたときにタイムが崩れました",
    "例：次はOLL/PLLの2面認識を定着させ、スローターニングで先読みを強化したいです",
] as const;

const PILL = "flex h-[clamp(1.9rem,3.15dvh,2.125rem)] cursor-pointer items-center gap-1.5 bg-dark px-2.5 text-[clamp(.75rem,.73vw,.875rem)] font-medium whitespace-nowrap text-white outline-none transition-colors hover:bg-deep focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40";
const ACTION_BTN = "flex h-[clamp(2.75rem,5.2dvh,3.5rem)] min-w-[clamp(9rem,11vw,13.1875rem)] cursor-pointer items-center justify-center gap-2.5 px-5 text-[clamp(1rem,1.25vw,1.5rem)] font-bold whitespace-nowrap text-white outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45";

/**
 * Figma `Page / Project / Roadmap / Review / Input` (`2167:4821`), `Judging` (`2256:7654`),
 * `ResultFail` (`2167:4908`), `ResultSuccess` (`2167:5021`) — Q134.
 */
export function PhaseReviewPanel( { projectId, phase, upcoming, completeRequested, version: initialVersion, initialJudgeRemaining }: {
    projectId: string;
    phase: ProjectPhase;
    upcoming: ProjectPhase[];
    version: number;
    completeRequested?: boolean;
    initialJudgeRemaining: number;
} ) {

    const router = useRouter();
    const ask = usePhaseAssistant();
    const setAppMenuHidden = useSetAtom( appMenuHiddenAtom );

    useEffect( () => {
        setAppMenuHidden( true );
        return () => setAppMenuHidden( false );
    }, [ setAppMenuHidden ] );

    const [ reflection, setReflection ] = useState( () => readPhaseReflection( phase.reflection ) );
    const [ saved, setSaved ] = useState( () => JSON.stringify( readPhaseReflection( phase.reflection ) ) );
    const [ requestState, setRequestState ] = useState<"idle" | "saving" | "error">( "idle" );
    const [ version, setVersion ] = useState( initialVersion );
    const [ stepIndex, setStepIndex ] = useState( 0 );
    const [ outcome, setOutcome ] = useState<PhaseReviewChoice[ "outcome" ]>( completeRequested ? "complete_project" : "extend" );
    const [ draft, setDraft ] = useState( EMPTY_PHASE_DRAFT );
    const [ draftDialogOpen, setDraftDialogOpen ] = useState( false );
    const [ verdict, setVerdict ] = useState<{ key: string; choice: PhaseReviewChoice; judgement: PhaseJudgement; approval: string | null; version: number } | null>( null );
    const [ screen, setScreen ] = useState<"input" | "result">( "input" );
    const [ runsLeft, setRunsLeft ] = useState( initialJudgeRemaining );
    const [ judging, setJudging ] = useState( false );
    const [ transitioning, setTransitioning ] = useState( false );
    const [ error, setError ] = useState( "" );
    const saveRequest = useRef<{ key: string; id: string } | null>( null );
    const transitionRequest = useRef<{ key: string; id: string } | null>( null );
    const judgeRequest = useRef<{ key: string; id: string } | null>( null );

    const changed = JSON.stringify( reflection ) !== saved;
    const needsPhase = outcome === "consolidate" || outcome === "redirect";
    const draftValid = phaseDraftSchema.safeParse( draft ).success;

    async function save() {
        if( !changed ) return version;
        if( requestState === "saving" ) return null;
        const key = JSON.stringify( reflection );
        if( saveRequest.current?.key !== key ) saveRequest.current = { key, id: crypto.randomUUID() };
        setRequestState( "saving" );
        setError( "" );
        try {
            const result = await savePhaseReflection( { projectId, phaseId: phase.id, reflection, version, requestId: saveRequest.current.id } );
            if( !result.ok ) {
                setError( result.message );
                setRequestState( "error" );
                return null;
            }
            setSaved( key );
            setVersion( result.version );
            setRequestState( "idle" );
            return result.version;
        } catch {
            setError( "通信エラーが発生しました。振り返りをもう一度保存してください。" );
            setRequestState( "error" );
            return null;
        }
    }

    useEffect( () => {
        if( !changed || requestState !== "idle" || judging || transitioning ) return;
        const handle = setTimeout( () => { void save(); }, 600 );
        return () => clearTimeout( handle );
    } );

    function currentChoice(): PhaseReviewChoice | null {
        const parsed = phaseReviewChoiceSchema.safeParse(
            outcome === "consolidate"
                ? { outcome, phase: draft }
                : outcome === "redirect"
                ? {
                    outcome,
                    operations: [
                        ...upcoming.map( item => ( { kind: "skip" as const, phaseId: item.id } ) ),
                        { kind: "add" as const, draft },
                    ],
                }
                : { outcome },
        );
        return parsed.success ? parsed.data : null;
    }

    const choice = currentChoice();
    const stateKey = JSON.stringify( { reflection, choice } );
    const valid = verdict && verdict.key === stateKey ? verdict : null;

    async function judge() {
        if( runsLeft <= 0 ) return;
        if( !choice ) {
            if( needsPhase ) setDraftDialogOpen( true );
            setError( "見直し後のフェーズ名と到達目標を入力してください。" );
            return;
        }
        setError( "" );
        setJudging( true );
        try {
            const key = JSON.stringify( { version, reflection, choice } );
            if( judgeRequest.current?.key !== key ) judgeRequest.current = { key, id: crypto.randomUUID() };
            const result = await judgePhaseTransition( { projectId, phaseId: phase.id, version, requestId: judgeRequest.current.id, reflection, choice } );
            if( "remaining" in result && typeof result.remaining === "number" ) setRunsLeft( result.remaining );
            if( "version" in result && typeof result.version === "number" ) { setVersion( result.version ); setSaved( JSON.stringify( reflection ) ); }
            if( !result.ok ) { setError( result.message ); return; }
            setVerdict( { key: stateKey, choice, judgement: result.judgement, approval: result.approval, version: result.version } );
            setScreen( "result" );
        } catch {
            setError( "通信エラーが発生しました。もう一度お試しください。" );
        } finally {
            setJudging( false );
        }
    }

    async function approve() {
        if( !valid || !valid.approval ) return;
        setTransitioning( true );
        setError( "" );
        try {
            const key = JSON.stringify( { version: valid.version, choice: valid.choice } );
            if( transitionRequest.current?.key !== key ) transitionRequest.current = { key, id: crypto.randomUUID() };
            const result = await approvePhaseTransition( { projectId, phaseId: phase.id, choice: valid.choice, version: valid.version, requestId: transitionRequest.current.id, approval: valid.approval } );
            if( !result.ok ) { setError( result.message ); return; }
            setVerdict( null );
            router.push( valid.choice.outcome === "extend"
                ? phaseHref( projectId, "tree", phase.id )
                : phaseHref( projectId, "roadmap", result.activePhaseId ?? phase.id ) );
        } catch {
            setError( "通信エラーが発生しました。もう一度お試しください。" );
        } finally {
            setTransitioning( false );
        }
    }

    const activeField = reviewReflectionFields[ stepIndex ];
    const roadmapHref = phaseHref( projectId, "roadmap" );

    // Result screen (`ResultFail` `2167:4908` / `ResultSuccess` `2167:5021`)
    if( screen === "result" && valid ) {
        const accepted = valid.judgement.accepted;
        return (
            <div className="relative isolate h-dvh w-full overflow-hidden bg-plum">
                <HideProjectNav/>
                <AppBackground layers={1} watermarks={[ REPORT_WORD ]}/>

                <Link href={`/project/${projectId}/dashboard`} aria-label="ダッシュボードへ" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
                </Link>

                <nav aria-label="戻る" className="absolute top-[5.6dvh] right-[5vw] z-10 flex gap-[.9vw]">
                    <button type="button" onClick={() => setScreen( "input" )} className={PILL}>
                        <Undo2 aria-hidden className="size-4"/>
                        振り返りへ
                    </button>
                    <Link href={roadmapHref} className={PILL}>
                        <Undo2 aria-hidden className="size-4"/>
                        ロードマップへ
                    </Link>
                </nav>

                <section className="absolute inset-y-0 right-[5vw] flex w-[min(90vw,62rem)] flex-col items-end justify-center pt-[10dvh] pb-[10dvh] text-right">
                    <div className="flex max-h-full w-full flex-col items-end gap-[clamp(1.5rem,3.8dvh,2.625rem)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        <div className="flex items-center justify-end gap-4">
                            { accepted ? (
                                <ShieldCheck aria-hidden className="size-[clamp(2rem,2.2vw,2.625rem)] shrink-0 text-teal" strokeWidth={2}/>
                            ) : (
                                <AlertCircle aria-hidden className="size-[clamp(2rem,2.15vw,2.5625rem)] shrink-0 text-white" strokeWidth={2}/>
                            ) }
                            <h1 className="text-[clamp(1.75rem,2.5vw,3rem)] leading-tight font-semibold text-white">
                                { accepted ? "AIの判定：この進め方で進められます" : "AIの判定：まだ進められません" }
                            </h1>
                        </div>

                        <section className="flex w-full flex-col items-end gap-4">
                            <h2 className="text-[clamp(1.1rem,1.25vw,1.5rem)] font-medium text-white">AIの判断まとめ</h2>
                            <p className="whitespace-pre-wrap text-[clamp(.95rem,1.04vw,1.25rem)] leading-[1.648] text-white wrap-anywhere">
                                {stripTrailingPeriods( valid.judgement.reason )}
                            </p>
                        </section>

                        { !accepted && valid.judgement.missing.length > 0 && (
                            <section className="flex w-full flex-col items-end gap-3.5">
                                <h2 className="text-[clamp(1.1rem,1.25vw,1.5rem)] font-bold text-white">足りないこと</h2>
                                <ul className="flex w-full flex-col gap-3">
                                    { valid.judgement.missing.map( ( item, index ) => (
                                        <li key={index} className="flex items-center justify-end gap-2.5 text-[clamp(.875rem,.83vw,1rem)] leading-[1.648] text-white">
                                            <span className="wrap-anywhere">{stripTrailingPeriods( item )}</span>
                                            <X aria-hidden className="size-[18px] shrink-0 text-white" strokeWidth={2.2}/>
                                        </li>
                                    ) ) }
                                </ul>
                            </section>
                        ) }

                        { valid.judgement.suggestions.length > 0 && (
                            <section className="flex w-full flex-col items-end gap-3.5">
                                <h2 className="text-[clamp(1.1rem,1.25vw,1.5rem)] font-bold text-white">できること</h2>
                                <ul className="flex w-full flex-col gap-3">
                                    { valid.judgement.suggestions.map( ( item, index ) => (
                                        <li key={index} className="flex items-center justify-end gap-2.5 text-[clamp(.875rem,.83vw,1rem)] leading-[1.648] text-white">
                                            <span className="wrap-anywhere">{stripTrailingPeriods( item )}</span>
                                            <Info aria-hidden className="size-[18px] shrink-0 text-white" strokeWidth={2}/>
                                        </li>
                                    ) ) }
                                </ul>
                            </section>
                        ) }

                        { error && <p role="alert" className="text-sm text-destructive">{error}</p> }

                        <div className="flex flex-wrap items-center justify-end gap-[clamp(1rem,1.35vw,1.625rem)] pt-2">
                            <button type="button" disabled={transitioning} onClick={() => setScreen( "input" )} className={cn( ACTION_BTN, "bg-deep hover:bg-dark" )}>
                                戻る
                            </button>
                            { accepted ? (
                                <button type="button" disabled={transitioning || requestState === "saving"} onClick={() => void approve()} className={cn( ACTION_BTN, "bg-teal hover:bg-teal/85" )}>
                                    { transitioning ? <><Spinner className="size-5"/>更新中…</> : `承認して進む（${phaseReviewLabel[ valid.choice.outcome ]}）` }
                                </button>
                            ) : (
                                <button type="button" onClick={() => setScreen( "input" )} className={cn( ACTION_BTN, "bg-teal hover:bg-teal/85" )}>
                                    修正する
                                </button>
                            ) }
                        </div>
                    </div>
                </section>
            </div>
        );
    }

    // Input & Judging screen (`2167:4821` / `2256:7654`)
    return (
        <div className="relative isolate h-dvh w-full overflow-hidden bg-plum">
            <HideProjectNav/>
            <AppBackground layers={2} watermarks={[ REPORT_WORD, REVIEW_WORD ]}/>

            <Link href={`/project/${projectId}/dashboard`} aria-label="ダッシュボードへ" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
            </Link>

            <nav aria-label="戻る" className="absolute top-[5.6dvh] right-[5vw] z-10 flex gap-[.9vw]">
                <Link href={roadmapHref} className={PILL}>
                    <Undo2 aria-hidden className="size-4"/>
                    ロードマップへ
                </Link>
            </nav>

            <section className="absolute inset-y-0 right-[5vw] flex w-[min(45vw,44.875rem)] flex-col items-end justify-center pt-[clamp(4.5rem,9.5dvh,6.5rem)] pb-[clamp(2.5rem,7dvh,5rem)] text-right">
                <div className="flex max-h-full w-full flex-col items-end gap-[clamp(.9rem,2.4dvh,2rem)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {/* Header */}
                    <header className="flex w-full flex-col items-end gap-[clamp(.45rem,1.2dvh,.9rem)] text-right font-medium text-white">
                        <p className="text-[clamp(.85rem,.98vw,1.2rem)] wrap-anywhere">{stripTrailingPeriods( phase.title )}</p>
                        <h1 className="text-[clamp(1.6rem,2.4vw,3rem)] leading-tight">フェーズ{phase.position}を振り返る</h1>
                        <p className="max-w-[37.125rem] text-[clamp(.82rem,.98vw,1.2rem)] leading-relaxed wrap-anywhere">
                            {stripTrailingPeriods( phase.objective )}
                        </p>
                    </header>

                    {/* Next-step dropdown (`Select / Roadmap / ReviewNextStep` `2256:8279`) */}
                    <div className={cn( "flex w-full flex-col items-end gap-3 transition-opacity", judging && "pointer-events-none opacity-45" )}>
                        <div className="flex items-center justify-end gap-3">
                            { needsPhase && (
                                <button
                                    type="button"
                                    onClick={() => setDraftDialogOpen( true )}
                                    className="cursor-pointer text-xs font-medium text-teal underline underline-offset-4 hover:text-teal/80"
                                >
                                    { draftValid ? "追加するフェーズを編集" : "追加するフェーズを入力" }
                                </button>
                            ) }
                            <span className="text-[clamp(1.1rem,1.25vw,1.5rem)] font-bold text-white">次の進め方を選ぶ</span>
                        </div>
                        <Select
                            value={outcome}
                            onValueChange={value => {
                                const next = value as PhaseReviewChoice[ "outcome" ];
                                setOutcome( next );
                                setError( "" );
                                if( next === "consolidate" || next === "redirect" ) setDraftDialogOpen( true );
                            }}
                        >
                            <SelectTrigger
                                aria-label="次の進め方を選ぶ"
                                className="h-[61px] w-full max-w-[39rem] justify-between rounded-none border-0 bg-field/27 px-7 text-base text-white hover:bg-field/38 focus-visible:ring-1 focus-visible:ring-teal"
                            >
                                <span className="flex-1 text-right">
                                    <SelectValue>{phaseReviewLabel[ outcome ]}</SelectValue>
                                </span>
                            </SelectTrigger>
                            <SelectContent
                                alignItemWithTrigger={false}
                                className="w-[min(92vw,39rem)] rounded-none border border-field/45 bg-dark p-0 shadow-[0_10px_12px_#00000073]"
                            >
                                { ( Object.entries( phaseReviewLabel ) as [ PhaseReviewChoice[ "outcome" ], string ][] ).map( ( [ value, label ], idx ) => {
                                    const disabled = value === "advance" && !upcoming.length;
                                    const selected = outcome === value;
                                    return (
                                        <SelectItem
                                            key={value}
                                            value={value}
                                            disabled={disabled}
                                            className={cn(
                                                "flex w-full cursor-pointer items-center justify-between gap-3 rounded-none px-[18px] py-3.5 text-right outline-none [&_[data-slot=select-item-text]]:w-full [&_[data-slot=select-item-text]]:justify-between [&>span:last-child]:hidden",
                                                idx > 0 && "border-t border-field/22",
                                                selected ? "border-r-[3px] border-r-teal bg-teal/14 font-bold text-teal" : "font-medium text-white/92 focus:bg-selected",
                                                disabled && "cursor-not-allowed text-white/50 opacity-100",
                                            )}
                                        >
                                            <Check aria-hidden className={cn( "size-4 shrink-0 text-teal", !selected && "invisible" )}/>
                                            <span className="flex flex-1 flex-col items-end gap-0.5 text-right">
                                                <span className="text-[15px]">{label}</span>
                                                { disabled && <span className="text-xs font-normal text-white/45">予定フェーズがある場合のみ選択可能</span> }
                                            </span>
                                        </SelectItem>
                                    );
                                } ) }
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Stepped reflection (`1 / 2 / 3`) */}
                    <div className={cn( "flex w-full flex-col items-end gap-3 transition-opacity", judging && "pointer-events-none opacity-45" )}>
                        <label htmlFor={`review-field-${activeField.key}`} className="text-[clamp(1.1rem,1.25vw,1.5rem)] font-bold text-white">
                            {activeField.label}
                        </label>
                        <p className="text-sm leading-snug text-white/60">
                            {HELPER_TEXT[ stepIndex ]}
                        </p>
                        <textarea
                            id={`review-field-${activeField.key}`}
                            maxLength={4000}
                            value={reflection[ activeField.key ]}
                            placeholder={PLACEHOLDER_TEXT[ stepIndex ]}
                            onChange={event => {
                                setReflection( value => ( { ...value, [ activeField.key ]: event.target.value } ) );
                                if( requestState === "error" ) setRequestState( "idle" );
                            }}
                            className="h-[clamp(8.5rem,17dvh,11.25rem)] w-full resize-none rounded-none border-0 bg-field/27 p-4 text-sm leading-relaxed text-white placeholder:text-white/45 outline-none focus-visible:ring-1 focus-visible:ring-teal"
                            {...NO_AUTOFILL}
                        />
                        <div className="flex w-full items-center justify-between pt-0.5">
                            <div className="flex items-center gap-3">
                                { reviewReflectionFields.map( ( field, index ) => {
                                    const isCurrent = index === stepIndex;
                                    const answered = reflection[ field.key ].trim().length > 0;
                                    return (
                                        <button
                                            key={field.key}
                                            type="button"
                                            onClick={() => setStepIndex( index )}
                                            aria-label={`質問${index + 1}：${field.label}`}
                                            aria-current={isCurrent ? "step" : undefined}
                                            className={cn(
                                                "flex size-[39px] cursor-pointer items-center justify-center rounded-full text-base font-black text-white transition-colors outline-none focus-visible:ring-2 focus-visible:ring-teal",
                                                isCurrent ? "bg-teal/25 ring-2 ring-teal" : answered ? "bg-teal/40" : "bg-white/12 hover:bg-white/20",
                                            )}
                                        >
                                            {index + 1}
                                        </button>
                                    );
                                } ) }
                            </div>
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    aria-label="前の質問"
                                    disabled={stepIndex === 0}
                                    onClick={() => setStepIndex( i => Math.max( 0, i - 1 ) )}
                                    className="flex size-8 cursor-pointer items-center justify-center text-white/80 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                                >
                                    <ChevronLeft className="size-5"/>
                                </button>
                                <button
                                    type="button"
                                    aria-label="次の質問"
                                    disabled={stepIndex === reviewReflectionFields.length - 1}
                                    onClick={() => setStepIndex( i => Math.min( reviewReflectionFields.length - 1, i + 1 ) )}
                                    className="flex size-8 cursor-pointer items-center justify-center text-white/80 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                                >
                                    <ChevronRight className="size-5"/>
                                </button>
                            </div>
                        </div>

                        <div className="flex w-full items-center justify-between gap-4 pt-1">
                            <p role="status" className="text-xs text-white/60">
                                { requestState === "saving" ? "保存中…" : changed ? "未保存の変更があります" : "振り返りの下書きを保存済みです" }
                            </p>
                            <button
                                type="button"
                                disabled={requestState === "saving"}
                                onClick={async () => {
                                    if( await save() === null ) return;
                                    ask( {
                                        projectId,
                                        context: { page: "phase_review", viewed_phase_id: phase.id },
                                        text: "現在のフェーズの振り返りを手伝ってください。フェーズの振り返りと作業記録を読んで、次に進むか、延長するか、定着を挟むか、方向を見直すか、夢を達成したかを一緒に考え、提案してください。",
                                    } );
                                }}
                                className="cursor-pointer text-xs font-medium text-teal underline underline-offset-4 hover:text-teal/80 disabled:opacity-45"
                            >
                                AIと振り返る
                            </button>
                        </div>
                    </div>

                    { error && <p role="alert" className="text-right text-xs text-destructive">{error}</p> }

                    {/* Footer actions: 下書きを保存 (dark) + 提出 N/3 (teal, disabled at 0/3) */}
                    <div className="flex flex-wrap items-center justify-end gap-[clamp(1rem,1.35vw,1.625rem)] pt-1">
                        <button
                            type="button"
                            disabled={!changed || requestState === "saving" || judging || transitioning}
                            onClick={() => void save()}
                            className={cn( ACTION_BTN, "bg-deep hover:bg-dark" )}
                        >
                            下書きを保存
                        </button>
                        <button
                            type="button"
                            disabled={requestState === "saving" || judging || transitioning || runsLeft <= 0}
                            onClick={() => void judge()}
                            className={cn( ACTION_BTN, "bg-teal hover:bg-teal/85" )}
                        >
                            { judging ? <><Spinner className="size-5"/>判定中…</> : `提出 ${runsLeft}/${JUDGE_CAP}` }
                        </button>
                    </div>
                </div>
            </section>

            {/* Modal for the required phase draft when `consolidate` or `redirect` is selected */}
            <Dialog open={draftDialogOpen} onOpenChange={setDraftDialogOpen}>
                <DialogContent className="sm:max-w-[35rem]">
                    <DialogHeader className="gap-2 pr-8">
                        <DialogTitle>{ outcome === "redirect" ? "方向見直し後のフェーズ" : "定着フェーズの内容" }</DialogTitle>
                        <DialogDescription className="text-xs leading-relaxed text-white/80">
                            { outcome === "redirect" && upcoming.length > 0
                                ? `予定フェーズ（${upcoming.map( item => item.title ).join( "、" )}）をスキップし、次のフェーズを追加します`
                                : "判定するには、追加するフェーズ名と到達目標を入力してください" }
                        </DialogDescription>
                    </DialogHeader>
                    <PhaseFields value={draft} onChange={setDraft}/>
                    <DialogFooter className="pt-1">
                        <Button type="button" size="modal" onClick={() => setDraftDialogOpen( false )}>
                            完了
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );

}
