"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, BookOpen, GitFork, Plus } from "lucide-react";
import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activateNextPhase, applyManualRoadmapChange } from "@/app/project/[projectId]/(ready)/roadmap/serverActions";
import { buildDiscussionPrompt } from "@/lib/phases/relevance/discussion";
import { DISCUSS, PASS } from "@/lib/phases/relevance/config";
import { phaseDraftSchema, phaseHref, phaseStatusLabel } from "@/lib/phases/roadmap";
import type { PhaseDraft, ProjectPhase, RoadmapOperation } from "@/lib/phases/types";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { cn } from "@/lib/utils";
import { EMPTY_PHASE_DRAFT, PhaseFields } from "./phase-fields";
import { PhaseStatusBadge } from "./phase-status";
import { PhaseSummary } from "./phase-summary";
import { usePhaseAssistant } from "./phase-assistant";
import { ROADMAP_SKEW_DEG, ROADMAP_SLANT, RoadmapConnector, splitCriteria } from "./roadmap-connector";
import { ScoreCard } from "./score-card";
import { useDraftScoring } from "./use-draft-scoring";

type DialogState = { kind: "add" } | { kind: "edit" | "skip" | "delete"; phase: ProjectPhase };

const DARK_ACTION = "inline-flex h-[clamp(2.35rem,4.4dvh,3.125rem)] cursor-pointer items-center justify-center gap-1.5 bg-dark px-[clamp(.65rem,1vw,1.1rem)] text-[clamp(.78rem,.94vw,1.1rem)] font-medium whitespace-nowrap text-white outline-none transition-colors hover:bg-deep focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45";
const TEAL_ACTION = "inline-flex h-[clamp(2.35rem,4.4dvh,3.125rem)] cursor-pointer items-center justify-center gap-1.5 bg-teal px-[clamp(.75rem,1.2vw,1.35rem)] text-[clamp(.78rem,.94vw,1.1rem)] font-medium whitespace-nowrap text-white outline-none transition-colors hover:bg-teal/85 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45";
const ICON_ACTION = "inline-flex size-[clamp(2.35rem,4.4dvh,3.125rem)] shrink-0 cursor-pointer items-center justify-center bg-dark text-white outline-none transition-colors hover:bg-deep focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * Figma `Page / Project / Roadmap / Default` (`2168:3054`, Q132):
 * Left diagonal stack of parallelograms (active/upcoming → completed/skipped with chips → dashed `＋` add slot),
 * right `TrapeziumPanel` with details, 1/2/3 criteria circles, and status-specific actions (`振り返りを開始` teal, all others dark).
 */
export function RoadmapBoard( { projectId, dream, blockedMessage, phases, viewedId, version, editable, canAdd }: {
    projectId: string;
    dream: string;
    blockedMessage: string | null;
    phases: ProjectPhase[];
    viewedId: string | undefined;
    version: number;
    editable: boolean;
    /** at least one phase is completed */
    canAdd: boolean;
} ) {

    const router = useRouter();
    const ask = usePhaseAssistant();
    const scoring = useDraftScoring( projectId );
    const query = useSearchParams();
    const [ focusedId, setFocusedId ] = useState<string | undefined>( viewedId ?? phases[ 0 ]?.id );
    const [ dialog, setDialog ] = useState<DialogState | null>( null );
    const [ draft, setDraft ] = useState( EMPTY_PHASE_DRAFT );
    const [ busy, setBusy ] = useState( false );
    const [ error, setError ] = useState( "" );
    const [ notice, setNotice ] = useState( "" );
    const request = useRef<{ key: string; id: string } | null>( null );
    const restoreFocus = useRef<HTMLElement | null>( null );
    const heading = useRef<HTMLHeadingElement>( null );
    const scrollerRef = useRef<HTMLDivElement>( null );
    const listRef = useRef<HTMLOListElement>( null );

    // follow server updates if URL changes the viewed phase
    useEffect( () => {
        if( viewedId ) setFocusedId( viewedId );
    }, [ viewedId ] );

    const upcoming = useMemo( () => phases.filter( phase => phase.status === "upcoming" ), [ phases ] );
    const hasActive = phases.some( phase => phase.status === "active" );
    const orderedPhases = useMemo( () => [
        ...phases.filter( phase => phase.status === "active" || phase.status === "upcoming" ),
        ...phases.filter( phase => phase.status === "completed" || phase.status === "skipped" ),
    ], [ phases ] );

    const focusedPhase = orderedPhases.find( phase => phase.id === focusedId )
        ?? orderedPhases.find( phase => phase.id === viewedId )
        ?? orderedPhases[ 0 ]
        ?? null;

    // Position every parallelogram along the diagonal as the list scrolls (matches JourneyScreen).
    const place = useCallback( () => {
        const scroller = scrollerRef.current;
        const list = listRef.current;
        if( !scroller || !list ) return;

        const box = scroller.getBoundingClientRect();
        const mid = box.top + box.height / 2;

        list.querySelectorAll<HTMLElement>( "[data-phase-item]" ).forEach( item => {
            const r = item.getBoundingClientRect();
            item.style.setProperty( "--sx", `${ -( r.top + r.height / 2 - mid ) * ROADMAP_SLANT }px` );
        } );
    }, [] );

    useEffect( () => {
        place();
        let frame = 0;
        const onChange = () => { cancelAnimationFrame( frame ); frame = requestAnimationFrame( place ); };
        const scroller = scrollerRef.current;
        scroller?.addEventListener( "scroll", onChange, { passive: true } );
        window.addEventListener( "resize", onChange );
        return () => { cancelAnimationFrame( frame ); scroller?.removeEventListener( "scroll", onChange ); window.removeEventListener( "resize", onChange ); };
    }, [ place, orderedPhases.length, focusedPhase?.id, editable ] );

    function openDialog( next: DialogState ) {
        restoreFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setError( "" );
        setNotice( "" );
        setDraft( next.kind === "edit" && "phase" in next ? next.phase : EMPTY_PHASE_DRAFT );
        scoring.reset();
        setDialog( next );
    }

    async function apply( operation: RoadmapOperation, approval?: string ) {
        if( busy ) return;
        const key = JSON.stringify( { version, operation, approval } );
        if( request.current?.key !== key ) request.current = { key, id: crypto.randomUUID() };
        setError( "" );
        setNotice( "" );
        setBusy( true );
        try {
            const result = await applyManualRoadmapChange( { projectId, version, requestId: request.current.id, operation, approval } );
            if( !result.ok ) {
                setError( result.message );
                if( "conflict" in result && result.conflict ) {
                    setDialog( null );
                    router.refresh();
                }
                return;
            }
            request.current = null;
            setDialog( null );
            setNotice( "ロードマップを更新しました。" );
            if( operation.kind === "delete" && query.get( "phase" ) === operation.phaseId ) {
                router.replace( phaseHref( projectId, "roadmap" ) );
            }
        } catch {
            setError( "通信エラーが発生しました。もう一度お試しください。" );
        } finally {
            setBusy( false );
        }
    }

    async function activateNext( phase: ProjectPhase ) {
        setBusy( true );
        setError( "" );
        const key = `activate:${version}`;
        if( request.current?.key !== key ) request.current = { key, id: crypto.randomUUID() };
        try {
            const result = await activateNextPhase( { projectId, version, requestId: request.current.id } );
            if( !result.ok ) setError( result.message );
            else {
                request.current = null;
                setNotice( "次のフェーズを開始しました。" );
                router.replace( phaseHref( projectId, "roadmap", phase.id ) );
            }
        } catch {
            setError( "通信エラーが発生しました。もう一度お試しください。" );
        } finally {
            setBusy( false );
        }
    }

    const scoringDialog = dialog?.kind === "add" || dialog?.kind === "edit";
    const parsedDraft = phaseDraftSchema.safeParse( draft );
    const dialogOp = dialog?.kind === "add" ? "add" : dialog?.kind === "edit" ? `edit:${dialog.phase.id}` : null;
    const entries = dialogOp && parsedDraft.success ? [ { op: dialogOp, draft: parsedDraft.data } ] : [];
    const scored = scoringDialog && parsedDraft.success ? scoring.current( entries ) : null;
    const passed = Boolean( scored?.items[ 0 ]?.passed && scored.items[ 0 ].token );

    function submitDialog() {
        if( !dialog ) return;
        if( dialog.kind === "delete" || dialog.kind === "skip" ) {
            void apply( { kind: dialog.kind, phaseId: dialog.phase.id } );
            return;
        }
        if( !scored || !dialogOp ) return;
        const approval = scored.items[ 0 ]?.token;
        if( !approval || !parsedDraft.success ) return;
        void apply( dialog.kind === "add"
            ? { kind: "add", draft: parsedDraft.data }
            : { kind: "edit", phaseId: dialog.phase.id, draft: parsedDraft.data }, approval );
    }

    async function checkWithAi() {
        if( !parsedDraft.success ) {
            setError( "フェーズ名と到達目標を入力してください。" );
            return;
        }
        setError( "" );
        await scoring.score( entries );
    }

    function discuss() {
        if( !scored || !dialog || dialog.kind === "delete" || dialog.kind === "skip" || !parsedDraft.success ) return;
        const phaseId = dialog.kind === "edit" ? dialog.phase.id : undefined;
        ask( {
            projectId,
            context: { page: "roadmap_counselling" },
            text: buildDiscussionPrompt( dialog.kind, [ { draft: parsedDraft.data, score: scored.items[ 0 ].score, advice: scored.items[ 0 ].advice, issues: scored.items[ 0 ].issues } ], phaseId ),
        }, { drawer: false } );
        setDialog( null );
        router.push( `/project/${projectId}/roadmap-counselling?mode=${dialog.kind}` );
    }

    const confirming = dialog?.kind === "delete" || dialog?.kind === "skip";
    const isDelete = dialog?.kind === "delete";
    const upcomingIndex = focusedPhase ? upcoming.findIndex( item => item.id === focusedPhase.id ) : -1;
    const canActivateFocused = editable && !hasActive && focusedPhase && upcoming[ 0 ]?.id === focusedPhase.id;
    const criteria = focusedPhase ? splitCriteria( focusedPhase.completion_criteria ) : [];

    return (
        <ProjectScene>
            {/* background watermark */}
            <p aria-hidden className="pointer-events-none absolute top-[41%] left-[34%] -translate-x-1/2 -translate-y-1/2 text-[9.5vw] leading-none font-black tracking-[0.03em] whitespace-nowrap text-white/14 select-none [text-shadow:0.73vw_0.63vw_0.21vw_#00000014]">
                ROADMAP
            </p>

            {/* left diagonal parallelogram stack */}
            <div
                ref={scrollerRef}
                className="absolute inset-y-0 left-0 w-[62%] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent,black_8%,black_90%,transparent)]"
            >
                <ol
                    ref={listRef}
                    aria-label="フェーズ一覧"
                    className="ml-[max(var(--nav-gutter),17.5vw)] flex w-[min(37vw,44.5rem)] flex-col items-center py-[14dvh]"
                >
                    { orderedPhases.map( ( phase, idx ) => {
                        const selected = focusedPhase?.id === phase.id;
                        const isHistory = phase.status === "completed" || phase.status === "skipped";

                        return (
                            <li key={phase.id} id={`phase-${phase.id}`} className="flex w-full flex-col items-center">
                                { idx > 0 && (
                                    <div data-phase-item className="will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                                        <RoadmapConnector className="h-[clamp(2.5rem,6.5dvh,4.75rem)]"/>
                                    </div>
                                ) }
                                <div
                                    data-phase-item
                                    className={cn(
                                        "relative w-full will-change-transform transition-[margin] duration-200 motion-reduce:transition-none",
                                        selected && "-mx-[3.6%] w-[107.2%]",
                                    )}
                                    style={{ transform: "translateX(var(--sx, 0px))" }}
                                >
                                    <button
                                        type="button"
                                        onClick={() => setFocusedId( phase.id )}
                                        aria-pressed={selected}
                                        className="group relative block w-full cursor-pointer text-left outline-none"
                                    >
                                        <span
                                            aria-hidden
                                            className={cn(
                                                "absolute inset-0 border-2 transition-colors group-focus-visible:ring-3 group-focus-visible:ring-ring/50",
                                                selected ? "border-teal bg-field/45" : isHistory ? "border-white/15 bg-field/22 group-hover:bg-field/35" : "border-transparent bg-field/32 group-hover:bg-field/45",
                                            )}
                                            style={{ transform: `skewX(-${ROADMAP_SKEW_DEG}deg)` }}
                                        />
                                        <span
                                            className={cn(
                                                "relative flex flex-col gap-1 px-[clamp(2rem,3.4vw,3.5rem)] transition-[padding] duration-200 motion-reduce:transition-none",
                                                selected ? "py-[clamp(1.1rem,2.6dvh,1.75rem)]" : "py-[clamp(.85rem,1.9dvh,1.35rem)]",
                                            )}
                                        >
                                            <span className="flex items-center justify-between gap-3 text-[clamp(.8rem,.94vw,1.125rem)] text-[#e6cada]">
                                                <span>フェーズ {phase.position}</span>
                                                <span className="flex items-center gap-2">
                                                    { isHistory ? (
                                                        <span className="inline-flex h-5 items-center rounded-full bg-dark/90 px-2.5 text-[11px] font-medium text-white">
                                                            {phaseStatusLabel( phase )}
                                                        </span>
                                                    ) : (
                                                        <span>{phaseStatusLabel( phase )}</span>
                                                    ) }
                                                </span>
                                            </span>
                                            <span className={cn( "truncate font-bold text-[#fff6fc]", selected ? "text-[clamp(1.15rem,1.5vw,1.8rem)] leading-tight" : "text-[clamp(1rem,1.35vw,1.625rem)] leading-tight" )}>
                                                {stripTrailingPeriods( phase.title )}
                                            </span>
                                            <span className={cn( "line-clamp-2 text-[#fff6fc]/90", selected ? "text-[clamp(.82rem,.99vw,1.1875rem)] leading-snug" : "text-[clamp(.76rem,.89vw,1.0625rem)] leading-snug" )}>
                                                {stripTrailingPeriods( phase.objective )}
                                            </span>
                                        </span>
                                    </button>
                                </div>
                            </li>
                        );
                    } ) }

                    {/* Bottom dashed `＋` slot: always the very last item (Q132) */}
                    { editable && (
                        <li className="flex w-full flex-col items-center">
                            { orderedPhases.length > 0 && (
                                <div data-phase-item className="will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                                    <RoadmapConnector className="h-[clamp(2.5rem,6.5dvh,4.75rem)]"/>
                                </div>
                            ) }
                            <div data-phase-item className="relative w-full will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                                <button
                                    type="button"
                                    disabled={busy || !canAdd}
                                    title={canAdd ? "フェーズを追加" : "フェーズを追加するには、先に1つ以上のフェーズを完了してください"}
                                    aria-label="フェーズを追加"
                                    onClick={() => openDialog( { kind: "add" } )}
                                    className="group relative flex h-[clamp(5.5rem,13.5dvh,9.125rem)] w-full cursor-pointer items-center justify-center outline-none disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                    <span
                                        aria-hidden
                                        className="absolute inset-0 border-2 border-dashed border-white/80 transition-colors group-hover:bg-white/6 group-focus-visible:ring-3 group-focus-visible:ring-ring/50 group-disabled:border-white/35"
                                        style={{ transform: `skewX(-${ROADMAP_SKEW_DEG}deg)` }}
                                    />
                                    <Plus aria-hidden className="relative size-[clamp(2rem,2.4vw,2.875rem)] text-[#fff6fc]" strokeWidth={1.8}/>
                                </button>
                            </div>
                        </li>
                    ) }
                </ol>
            </div>

            {/* Right diagonal panel (bottom padding clears the bottom-right assistant FAB) */}
            <TrapeziumPanel
                shape="narrow"
                contentClassName="flex flex-col pt-[clamp(3.75rem,8.5dvh,6.5rem)] pr-[clamp(1.5rem,3.6vw,4.8rem)] pb-[clamp(5.25rem,10dvh,7rem)] pl-[clamp(1rem,1.8vw,2.25rem)]"
            >
                <p role="status" className="sr-only">{notice}</p>

                <header className="flex shrink-0 flex-col items-end gap-2 text-right">
                    <h1 ref={heading} tabIndex={-1} className="text-[clamp(2rem,2.5vw,3rem)] leading-tight font-medium text-[#fff6fc] outline-none">
                        ロードマップ
                    </h1>
                    { dream && (
                        <p className="line-clamp-2 text-[clamp(.78rem,.83vw,1rem)] text-white/65 wrap-anywhere">
                            夢：{stripTrailingPeriods( dream )}
                        </p>
                    ) }
                    { blockedMessage && (
                        <p className="w-full rounded-[8px] border border-warning/50 bg-panel px-3 py-2 text-right text-xs text-white/90">
                            {blockedMessage}
                        </p>
                    ) }
                </header>

                { focusedPhase && (
                    <div className="mt-[clamp(.75rem,1.8dvh,1.5rem)] flex min-h-0 flex-1 flex-col items-end gap-[clamp(.65rem,1.6dvh,1.25rem)]">
                        {/* Selected phase title & badge */}
                        <div className="flex w-full shrink-0 flex-col items-end gap-1 text-right">
                            <div className="flex items-center justify-end gap-3">
                                <span className="text-[clamp(.82rem,.9vw,1.0625rem)] text-white">フェーズ {focusedPhase.position}</span>
                                <PhaseStatusBadge phase={focusedPhase}/>
                            </div>
                            <h2 className="text-[clamp(1.15rem,1.45vw,1.75rem)] leading-snug font-bold text-[#fff6fc] wrap-anywhere">
                                {stripTrailingPeriods( focusedPhase.title )}
                            </h2>
                        </div>

                        {/* Scrolling details */}
                        <div className="flex min-h-0 w-full flex-1 flex-col items-end gap-[clamp(.75rem,1.6dvh,1.35rem)] overflow-y-auto overscroll-contain text-right [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                            <section className="flex w-full flex-col items-end gap-1.5">
                                <h3 className="text-[clamp(1rem,1.15vw,1.4rem)] font-medium text-white">到達目標</h3>
                                <p className="whitespace-pre-wrap text-[clamp(.85rem,.98vw,1.2rem)] leading-snug text-white wrap-anywhere">
                                    {stripTrailingPeriods( focusedPhase.objective )}
                                </p>
                                { focusedPhase.description && (
                                    <p className="whitespace-pre-wrap text-[clamp(.76rem,.83vw,.98rem)] leading-snug text-white/65 wrap-anywhere">
                                        {stripTrailingPeriods( focusedPhase.description )}
                                    </p>
                                ) }
                            </section>

                            <section className="flex w-full flex-col items-end gap-2">
                                <h3 className="text-[clamp(1rem,1.15vw,1.4rem)] font-medium text-white">完了の目安</h3>
                                <ol className="flex w-full flex-col gap-2">
                                    { criteria.map( ( item, index ) => (
                                        <li key={index} className="flex items-center justify-end gap-3">
                                            <p className={cn( "flex-1 text-right text-[clamp(.8rem,.94vw,1.15rem)] leading-snug wrap-anywhere", item.defined ? "text-white" : "text-white/55" )}>
                                                {stripTrailingPeriods( item.text )}
                                            </p>
                                            <span aria-hidden className="flex size-[clamp(1.75rem,2vw,2.35rem)] shrink-0 items-center justify-center rounded-full bg-dark text-[clamp(.78rem,.83vw,1rem)] font-black text-white">
                                                {index + 1}
                                            </span>
                                        </li>
                                    ) ) }
                                </ol>
                            </section>

                            { focusedPhase.status === "completed" && (
                                <div className="w-full text-left">
                                    <PhaseSummary projectId={projectId} phase={focusedPhase}/>
                                </div>
                            ) }
                        </div>

                        { error && !dialog && <p role="alert" className="shrink-0 text-right text-xs text-destructive">{error}</p> }

                        {/* Bottom action bar: 振り返りを開始 is teal, every other button is dark (Q132) */}
                        <div className={cn( "flex w-full shrink-0 items-center justify-end gap-2 pt-1", focusedPhase.status === "active" ? "flex-nowrap" : "flex-wrap" )}>
                            { ( focusedPhase.status === "active" || focusedPhase.status === "completed" ) && (
                                <>
                                    <Link
                                        href={phaseHref( projectId, "journey", focusedPhase.id )}
                                        aria-label="ジャーニーを見る"
                                        title="ジャーニーを見る"
                                        className={ICON_ACTION}
                                    >
                                        <BookOpen aria-hidden className="size-5"/>
                                    </Link>
                                    <Link
                                        href={phaseHref( projectId, "tree", focusedPhase.id )}
                                        aria-label="ツリーを見る"
                                        title="ツリーを見る"
                                        className={ICON_ACTION}
                                    >
                                        <GitFork aria-hidden className="size-5"/>
                                    </Link>
                                </>
                            ) }

                            { editable && focusedPhase.status === "active" && (
                                <>
                                    <button
                                        type="button"
                                        className={DARK_ACTION}
                                        onClick={() => ask( {
                                            projectId,
                                            context: { page: "roadmap", viewed_phase_id: focusedPhase.id },
                                            text: "進行中のフェーズの到達目標を確認して、既存のツリーに追加できる具体的なタスクを提案してください。",
                                        } )}
                                    >
                                        AIとツリーを作る
                                    </button>
                                    <Link href={`/project/${projectId}/roadmap/review`} className={TEAL_ACTION}>
                                        振り返りを開始
                                    </Link>
                                </>
                            ) }

                            { editable && focusedPhase.status === "skipped" && (
                                <button
                                    type="button"
                                    disabled={busy}
                                    className={DARK_ACTION}
                                    onClick={() => void apply( { kind: "restore", phaseId: focusedPhase.id } )}
                                >
                                    スキップを取り消す
                                </button>
                            ) }

                            { editable && upcomingIndex >= 0 && (
                                <>
                                    { canActivateFocused && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            className={DARK_ACTION}
                                            onClick={() => void activateNext( focusedPhase )}
                                        >
                                            このフェーズを始める
                                        </button>
                                    ) }
                                    <button
                                        type="button"
                                        disabled={busy}
                                        className={DARK_ACTION}
                                        onClick={() => openDialog( { kind: "edit", phase: focusedPhase } )}
                                    >
                                        編集
                                    </button>
                                    <button
                                        type="button"
                                        aria-label={`${focusedPhase.title}を上に移動`}
                                        title="上へ移動"
                                        disabled={busy || upcomingIndex === 0}
                                        className={cn( ICON_ACTION, "disabled:cursor-not-allowed disabled:opacity-40" )}
                                        onClick={() => void apply( { kind: "move", phaseId: focusedPhase.id, direction: -1 } )}
                                    >
                                        <ArrowUp aria-hidden className="size-4"/>
                                    </button>
                                    <button
                                        type="button"
                                        aria-label={`${focusedPhase.title}を下に移動`}
                                        title="下へ移動"
                                        disabled={busy || upcomingIndex === upcoming.length - 1}
                                        className={cn( ICON_ACTION, "disabled:cursor-not-allowed disabled:opacity-40" )}
                                        onClick={() => void apply( { kind: "move", phaseId: focusedPhase.id, direction: 1 } )}
                                    >
                                        <ArrowDown aria-hidden className="size-4"/>
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busy}
                                        className={DARK_ACTION}
                                        onClick={() => openDialog( { kind: "skip", phase: focusedPhase } )}
                                    >
                                        スキップ
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busy}
                                        className={DARK_ACTION}
                                        onClick={() => openDialog( { kind: "delete", phase: focusedPhase } )}
                                    >
                                        削除
                                    </button>
                                </>
                            ) }
                        </div>
                    </div>
                ) }
            </TrapeziumPanel>

            {/* Add / Edit / Skip (`2204:9893`) / Delete (`2228:8349`) dialog */}
            <Dialog open={dialog !== null} onOpenChange={open => { if( !open && !busy ) setDialog( null ); }}>
                <DialogContent
                    className={cn( "max-h-[90dvh] overflow-y-auto", confirming ? "sm:max-w-[30rem]" : "sm:max-w-[35rem]" )}
                    showCloseButton={!busy}
                    finalFocus={() => restoreFocus.current?.isConnected ? restoreFocus.current : heading.current}
                >
                    <DialogHeader className="gap-2 pr-8">
                        <DialogTitle className={cn( isDelete && "text-destructive" )}>
                            { dialog?.kind === "add"
                                ? "フェーズを追加"
                                : dialog?.kind === "edit"
                                ? "フェーズを編集"
                                : dialog?.kind === "skip"
                                ? `「${dialog.phase.title}」をスキップしますか？`
                                : dialog?.kind === "delete"
                                ? `「${dialog.phase.title}」を削除しますか？`
                                : "" }
                        </DialogTitle>
                        { dialog?.kind === "skip" && (
                            <DialogDescription className="text-xs leading-relaxed text-white/85">
                                予定フェーズをスキップします
                                <br/>
                                あとからロードマップ画面で「スキップを取り消す」ことができます
                            </DialogDescription>
                        ) }
                        { dialog?.kind === "delete" && (
                            <DialogDescription className="text-xs leading-relaxed text-white/85">
                                予定フェーズをロードマップから削除します
                                <br/>
                                この操作は元に戻せません
                            </DialogDescription>
                        ) }
                    </DialogHeader>
                    <form className="grid gap-3" onSubmit={event => { event.preventDefault(); submitDialog(); }}>
                        { !confirming && <PhaseFields value={draft} onChange={setDraft} disabled={busy || scoring.busy}/> }
                        { scored && <ScoreCard score={scored.items[ 0 ]}/> }
                        { scored && !passed && (
                            <p className="text-xs text-white/80">
                                { scored.items[ 0 ].score >= DISCUSS
                                    ? `合格には${PASS}点以上が必要です。相談ページでAIと内容を改善しましょう`
                                    : "内容を書き直す必要があります。相談ページでAIと考え直しましょう" }
                            </p>
                        ) }
                        { scoringDialog && scoring.remaining !== null && (
                            <p className="text-[11px] text-white/55">今日のAI確認の残り：{scoring.remaining}回</p>
                        ) }
                        { ( error || scoring.error ) && <p role="alert" className="text-xs text-destructive">{error || scoring.error}</p> }
                        <DialogFooter className="pt-1">
                            <Button type="button" size="modal" variant="secondary" disabled={busy || scoring.busy} onClick={() => setDialog( null )}>
                                キャンセル
                            </Button>
                            { scoringDialog ? (
                                <>
                                    { scored && (
                                        <Button type="button" size="modal" variant={passed ? "secondary" : "default"} onClick={discuss}>
                                            相談ページで改善する
                                        </Button>
                                    ) }
                                    { !scored && (
                                        <Button type="button" size="modal" disabled={busy || scoring.busy || scoring.remaining === 0} onClick={() => void checkWithAi()}>
                                            { scoring.busy ? "確認中…" : "AIで確認する" }
                                        </Button>
                                    ) }
                                    { passed && (
                                        <Button type="submit" size="modal" disabled={busy}>
                                            { busy ? "更新中…" : dialog?.kind === "add" ? "追加する" : "保存する" }
                                        </Button>
                                    ) }
                                </>
                            ) : (
                                <Button type="submit" size="modal" disabled={busy} variant={isDelete ? "destructive" : "default"}>
                                    { busy ? "更新中…" : isDelete ? "削除する" : "スキップする" }
                                </Button>
                            ) }
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </ProjectScene>
    );

}
