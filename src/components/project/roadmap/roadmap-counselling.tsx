"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAtom, useAtomValue } from "jotai";
import { toast } from "sonner";
import { applyAiRoadmapChange, createInitialRoadmap, scorePhaseDrafts } from "@/app/project/[projectId]/(ready)/roadmap/serverActions";
import AssistantPageShell from "@/components/assistant/assistant-page-shell";
import { Chat } from "@/components/assistant/chat";
import { RoadmapOperations } from "@/components/assistant/roadmap-operations";
import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import HideProjectNav from "@/components/navigation/hide-project-nav";
import { assistantPageContextAtom } from "@/atoms/assistant_page_context_atom";
import { graphEditReviewedProposalAtom } from "@/atoms/graph_edit_reviewed_proposal_atom";
import { ChatProvider, useChatContext } from "@/providers/chat-provider";
import type { GatewayModel } from "@/lib/ai/models";
import { phaseDraftSchema, phaseHref, proposalEntries, type ProposalScoring, type RoadmapProposalDraft } from "@/lib/phases/roadmap";
import type { PhaseDraft, ProjectPhase } from "@/lib/phases/types";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { cn } from "@/lib/utils";
import { PhaseContext } from "./phase-context";
import { PhaseFields } from "./phase-fields";
import { usePhaseAssistant } from "./phase-assistant";
import { PhaseCornerIcon, ROADMAP_SKEW_DEG, ROADMAP_SLANT, RoadmapConnector, type PhaseCornerStatus } from "./roadmap-connector";
import { ScoreCard } from "./score-card";

export const SETUP_PROMPT = "夢を叶えるための最初のロードマップを一緒に考えたいです。保存済みの夢を読んで、私の経験・使える時間や環境・最初に挑戦したいことを質問してください。フェーズ数（1〜3）も確認して、回答後に初期ロードマップを提案してください。";

type ScoredItem = Extract<ProposalScoring, { ok: true }>[ "items" ][ number ];

function AutoSetup( { projectId }: { projectId: string } ) {
    const ask = usePhaseAssistant();
    const { messages } = useChatContext();
    const started = useRef( false );
    useEffect( () => {
        if( started.current ) return;
        started.current = true;
        if( messages.length === 0 ) ask( { projectId, context: { page: "roadmap_counselling" }, text: SETUP_PROMPT }, { drawer: false } );
    }, [ ask, messages.length, projectId ] );
    return null;
}

type CounsellingProps = {
    projectId: string;
    projectName: string;
    dream: string;
    mode: "setup" | "add" | "edit" | "plan";
    version: number;
    existingPhases: ProjectPhase[];
};

/** The counselling chat is its own conversation: it starts empty on every visit and is not shared with the drawer. */
export function RoadmapCounselling( { models, ...props }: CounsellingProps & { models: GatewayModel[] } ) {
    return (
        <ChatProvider models={models} persist={false}>
            <CounsellingPage {...props}/>
        </ChatProvider>
    );
}

/**
 * Figma `Page / Project / Roadmap / Counselling / …` (`2168:4954`…`2168:7079`, Q135):
 * Two-pane layout:
 * - Left: `ROADMAP` watermark + diagonal parallelogram stack (dashed 1/2/3 initially; filled when AI calls `propose_phases`,
 *   auto-expanding the first phase for diagonal editing, MVP 9.1.2 scoring only on user edits, confirming one by one).
 * - Right: `TrapeziumPanel shape="counselling"` with `ロードマップ相談`, `夢`, and the independent inline chat.
 */
function CounsellingPage( { projectId, projectName, dream, mode, version, existingPhases }: CounsellingProps ) {

    const { lastMessage, isBusy, sendMessage, resolvedModel } = useChatContext();
    const context = useAtomValue( assistantPageContextAtom );
    const [ reviewedIds, setReviewedIds ] = useAtom( graphEditReviewedProposalAtom );

    const phaseProposal = lastMessage?.role === "assistant"
        ? lastMessage.parts.findLast( part => part.type === "tool-propose_phases" && part.state === "output-available" )
        : undefined;

    const activeProposal = (
        !isBusy
        && phaseProposal
        && phaseProposal.type === "tool-propose_phases"
        && phaseProposal.state === "output-available"
        && phaseProposal.output.projectId === projectId
        && !reviewedIds.includes( phaseProposal.toolCallId )
    ) ? { toolCallId: phaseProposal.toolCallId, draft: phaseProposal.output } : null;

    const dismiss = ( toolCallId: string ) => {
        setReviewedIds( prev => prev.includes( toolCallId ) ? prev : [ ...prev, toolCallId ] );
    };

    const revise = ( toolCallId: string, draft: RoadmapProposalDraft, text: string ) => {
        dismiss( toolCallId );
        const count = draft.phases.length;
        void sendMessage(
            { text: `ロードマップ案を修正してください。propose_phases の ${draft.mode} を使います。${count ? `フェーズ数は${count}件です。` : ""}修正内容：${text}` },
            { body: { model: resolvedModel, project_id: projectId, context: { ...context, phase_count: count || undefined } } },
        );
    };

    return (
        <ProjectScene>
            <HideProjectNav/>
            <PhaseContext page="roadmap_counselling"/>
            { mode === "setup" && <AutoSetup projectId={projectId}/> }

            {/* background watermark */}
            <p aria-hidden className="pointer-events-none absolute top-[41%] left-[25%] -translate-x-1/2 -translate-y-1/2 text-[9vw] leading-none font-black tracking-[0.03em] whitespace-nowrap text-white/14 select-none [text-shadow:0.73vw_0.63vw_0.21vw_#00000014]">
                ROADMAP
            </p>

            {/* left stack */}
            { activeProposal ? (
                <CounsellingProposalStack
                    key={activeProposal.toolCallId}
                    draft={activeProposal.draft}
                    existingPhases={existingPhases}
                    onFinish={() => dismiss( activeProposal.toolCallId )}
                    onRevise={text => revise( activeProposal.toolCallId, activeProposal.draft, text )}
                />
            ) : (
                <CounsellingIdleStack mode={mode} existingPhases={existingPhases} version={version}/>
            ) }

            {/* right diagonal panel with header + inline chat (no 手動で作成 / ロードマップへ戻る per Q135) */}
            <TrapeziumPanel
                shape="counselling"
                contentClassName="flex flex-col pt-[clamp(4.25rem,10dvh,6.75rem)] pr-[clamp(2rem,4.5vw,5.2rem)] pb-[clamp(2rem,4.5dvh,3.75rem)] pl-[clamp(1.25rem,2.2vw,2.75rem)]"
            >
                <header className="flex shrink-0 flex-col items-end gap-2.5 text-right">
                    <h1 className="text-[clamp(2rem,2.5vw,3rem)] leading-tight font-medium text-[#fff6fc]">ロードマップ相談</h1>
                    <p className="line-clamp-2 text-[clamp(.9rem,1.04vw,1.25rem)] font-medium text-[#fff6fc] wrap-anywhere">
                        夢：{stripTrailingPeriods( dream )}
                    </p>
                    <p className="text-[clamp(.82rem,1.04vw,1.1875rem)] text-white/55">
                        AIと相談して作るか、自分で書いてAIに確認してもらえます
                    </p>
                </header>

                <div className="mt-5 flex min-h-0 flex-1 flex-col">
                    <AssistantPageShell embedded>
                        <Chat project_id={projectId} project_name={projectName} variant="page" appearance="counselling" hideInlinePhaseProposal/>
                    </AssistantPageShell>
                </div>
            </TrapeziumPanel>
        </ProjectScene>
    );

}

function useDiagonalScroll( depKey: string ) {
    const scrollerRef = useRef<HTMLDivElement>( null );
    const listRef = useRef<HTMLDivElement>( null );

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
    }, [ place, depKey ] );

    return { scrollerRef, listRef };
}

/** Before a `propose_phases` output arrives: dashed 1/2/3 in `setup`, or existing phases in `add`/`edit`/`plan`. */
function CounsellingIdleStack( { mode, existingPhases }: { mode: CounsellingProps[ "mode" ]; existingPhases: ProjectPhase[]; version: number } ) {

    const showEmpty = mode === "setup" || existingPhases.length === 0;
    const { scrollerRef, listRef } = useDiagonalScroll( `${mode}:${existingPhases.length}` );

    return (
        <div
            ref={scrollerRef}
            className="absolute inset-y-0 left-0 w-[56%] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent,black_7%,black_92%,transparent)]"
        >
            <div ref={listRef} className="ml-[max(2rem,8.5vw)] flex w-[min(36vw,43.25rem)] flex-col items-center py-[14dvh]">
                { showEmpty ? (
                    [ 1, 2, 3 ].map( ( num, idx ) => (
                        <div key={num} className="flex w-full flex-col items-center">
                            { idx > 0 && (
                                <div data-phase-item className="will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                                    <RoadmapConnector/>
                                </div>
                            ) }
                            <div
                                data-phase-item
                                className="relative flex h-[clamp(5.75rem,13.5dvh,9.125rem)] w-full items-center justify-center will-change-transform"
                                style={{ transform: "translateX(var(--sx, 0px))" }}
                            >
                                <span aria-hidden className="absolute inset-0 border-2 border-dashed border-white/80" style={{ transform: `skewX(-${ROADMAP_SKEW_DEG}deg)` }}/>
                                <span className="relative text-[clamp(2rem,2.4vw,2.875rem)] font-medium text-[#fff6fc]">{num}</span>
                            </div>
                        </div>
                    ) )
                ) : (
                    <>
                        { existingPhases.map( ( phase, idx ) => (
                            <div key={phase.id} className="flex w-full flex-col items-center">
                                { idx > 0 && (
                                    <div data-phase-item className="will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                                        <RoadmapConnector className="h-[clamp(2.5rem,6.5dvh,4.75rem)]"/>
                                    </div>
                                ) }
                                <div data-phase-item className="relative w-full will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                                    <div className="relative flex flex-col gap-1 px-[clamp(2rem,3.4vw,3.5rem)] py-[clamp(.95rem,2dvh,1.4rem)]">
                                        <span aria-hidden className="absolute inset-0 bg-field/32" style={{ transform: `skewX(-${ROADMAP_SKEW_DEG}deg)` }}/>
                                        <span className="relative text-[clamp(.78rem,.85vw,1rem)] text-[#e6cada]">フェーズ {phase.position}</span>
                                        <span className="relative truncate text-[clamp(1rem,1.25vw,1.5rem)] font-bold text-[#fff6fc]">{stripTrailingPeriods( phase.title )}</span>
                                        <span className="relative line-clamp-2 text-[clamp(.78rem,.88vw,1.05rem)] text-[#fff6fc]/85">{stripTrailingPeriods( phase.objective )}</span>
                                        <PhaseCornerIcon status="confirmed" className="absolute -top-3 -right-2"/>
                                    </div>
                                </div>
                            </div>
                        ) ) }
                        { mode === "add" && (
                            <div className="flex w-full flex-col items-center">
                                <div data-phase-item className="will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                                    <RoadmapConnector className="h-[clamp(2.5rem,6.5dvh,4.75rem)]"/>
                                </div>
                                <div
                                    data-phase-item
                                    className="relative flex h-[clamp(5.75rem,13.5dvh,9.125rem)] w-full items-center justify-center will-change-transform"
                                    style={{ transform: "translateX(var(--sx, 0px))" }}
                                >
                                    <span aria-hidden className="absolute inset-0 border-2 border-dashed border-white/75" style={{ transform: `skewX(-${ROADMAP_SKEW_DEG}deg)` }}/>
                                    <span className="relative text-[clamp(1.2rem,1.5vw,1.8rem)] font-medium text-white/80">新規フェーズ提案待ち</span>
                                </div>
                            </div>
                        ) }
                    </>
                ) }
            </div>
        </div>
    );

}

/** Active AI proposal in the left stack: auto-expands phase 0, diagonally scrolls fields, MVP 9.1.2 scoring on edits only. */
function CounsellingProposalStack( { draft, existingPhases, onFinish, onRevise }: {
    draft: RoadmapProposalDraft;
    existingPhases: ProjectPhase[];
    onFinish: ( accepted: boolean ) => void;
    onRevise: ( text: string ) => void;
} ) {

    const router = useRouter();
    const initial = draft.mode === "initial";
    const [ phases, setPhases ] = useState<PhaseDraft[]>( draft.phases );
    // first editable phase auto-expands immediately (Q135)
    const [ expandedIndex, setExpandedIndex ] = useState<number>( 0 );
    const [ confirmed, setConfirmed ] = useState<boolean[]>( () => draft.phases.map( () => false ) );
    const [ scored, setScored ] = useState<Record<number, { key: string; item: ScoredItem }>>( {} );
    const [ scoringIndex, setScoringIndex ] = useState<number | null>( null );
    const [ remaining, setRemaining ] = useState<number | null>( null );
    const [ busy, setBusy ] = useState( false );
    const [ expired, setExpired ] = useState( false );
    const [ error, setError ] = useState( "" );
    const request = useRef<{ key: string; id: string } | null>( null );

    const original = useMemo( () => proposalEntries( draft ).map( entry => JSON.stringify( entry ) ), [ draft ] );
    const current: RoadmapProposalDraft = { ...draft, phases };
    const entries = proposalEntries( current );
    const keys = entries.map( entry => JSON.stringify( entry ) );
    const edited = keys.map( ( key, index ) => key !== original[ index ] );

    const tokens = entries.map( ( _, index ) => {
        if( !edited[ index ] ) return draft.approvals[ index ] ?? null;
        const result = scored[ index ];
        return result?.key === keys[ index ] && result.item.passed ? result.item.token : null;
    } );

    // Editable indices correspond to `phases` (for `initial` & `expansion` they are 1:1 with `entries`).
    // For `modify`, `draft.phases` is empty while `operations` may carry `edit` / `add` entries.
    const modifyOnly = !initial && phases.length === 0;
    const allTokensReady = entries.length > 0 && tokens.every( Boolean );

    const { scrollerRef, listRef } = useDiagonalScroll( `${expandedIndex}:${phases.length}:${existingPhases.length}` );

    async function scoreOne( index: number ) {
        const entry = entries[ index ];
        const parsed = phaseDraftSchema.safeParse( phases[ index ] );
        if( !entry || !parsed.success ) {
            setError( "フェーズ名と到達目標を入力してください。" );
            return;
        }
        setScoringIndex( index );
        setError( "" );
        try {
            const result = await scorePhaseDrafts( { projectId: draft.projectId, items: [ entry ] } );
            if( "remaining" in result && typeof result.remaining === "number" ) setRemaining( result.remaining );
            if( !result.ok ) { setError( result.message ); return; }
            setScored( prev => ( { ...prev, [ index ]: { key: keys[ index ], item: result.items[ 0 ] } } ) );
        } catch {
            setError( "通信エラーが発生しました。もう一度お試しください。" );
        } finally {
            setScoringIndex( null );
        }
    }

    async function submitProposal( nextConfirmed: boolean[] ) {
        if( !allTokensReady ) return;
        if( phases.length > 0 && !nextConfirmed.every( Boolean ) ) return;
        const approvals = tokens as string[];
        const key = JSON.stringify( entries );
        if( request.current?.key !== key ) request.current = { key, id: crypto.randomUUID() };
        const params = { projectId: draft.projectId, version: draft.version, requestId: request.current.id, phases, approvals };
        setBusy( true );
        setError( "" );
        try {
            const result = initial
                ? await createInitialRoadmap( params )
                : await applyAiRoadmapChange( {
                    ...params,
                    mode: draft.mode,
                    boundaryId: draft.boundaryId,
                    operations: draft.operations,
                } );
            if( !result.ok ) {
                if( "notApproved" in result && !edited.some( Boolean ) ) setExpired( true );
                else setError( result.message );
                return;
            }
            toast.success( initial ? "ロードマップを作成しました" : "ロードマップを更新しました" );
            onFinish( true );
            router.replace( phaseHref( draft.projectId, "roadmap" ) );
        } catch {
            setError( "通信エラーが発生しました。もう一度お試しください。" );
        } finally {
            setBusy( false );
        }
    }

    function confirmPhase( index: number ) {
        if( !tokens[ index ] ) return;
        const nextConfirmed = confirmed.map( ( c, i ) => i === index ? true : c );
        setConfirmed( nextConfirmed );
        const nextUnconfirmed = nextConfirmed.findIndex( c => !c );
        if( nextUnconfirmed >= 0 ) {
            setExpandedIndex( nextUnconfirmed );
            return;
        }
        // all phases confirmed -> submit roadmap
        void submitProposal( nextConfirmed );
    }

    function updatePhase( index: number, next: PhaseDraft ) {
        setPhases( items => items.map( ( item, i ) => i === index ? next : item ) );
        setConfirmed( prev => prev.map( ( c, i ) => i === index ? false : c ) );
        setExpired( false );
    }

    function statusFor( index: number ): { icon: PhaseCornerStatus; text: string; tone: string } {
        const isEdited = edited[ index ];
        const scoreEntry = isEdited && scored[ index ]?.key === keys[ index ] ? scored[ index ].item : null;
        if( confirmed[ index ] ) return { icon: "confirmed", text: "確定済み", tone: "text-[#72f3d4]" };
        if( !isEdited && draft.approvals[ index ] ) return { icon: "confirmed", text: "AI提案（そのまま確定できます）", tone: "text-[#72f3d4]" };
        if( scoreEntry ) {
            return scoreEntry.passed
                ? { icon: "confirmed", text: "AIチェック済み", tone: "text-[#72f3d4]" }
                : { icon: "rejected", text: "要修正（70点未満）", tone: "text-destructive" };
        }
        return { icon: "pending", text: "AIチェックが必要です", tone: "text-[#e6cada]" };
    }

    const phaseOffset = initial ? 0 : existingPhases.length;

    return (
        <div
            ref={scrollerRef}
            className="absolute inset-y-0 left-0 w-[56%] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent,black_6%,black_93%,transparent)]"
        >
            <div ref={listRef} className="ml-[max(1.5rem,7vw)] flex w-[min(42vw,50.25rem)] flex-col items-center py-[10dvh]">
                {/* In `expansion` / `modify`, show existing phases collapsed above */}
                { !initial && existingPhases.map( ( phase, idx ) => (
                    <div key={phase.id} className="flex w-full flex-col items-center">
                        { idx > 0 && (
                            <div data-phase-item className="will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                                <RoadmapConnector className="h-[clamp(2rem,5dvh,3.75rem)]"/>
                            </div>
                        ) }
                        <div data-phase-item className="relative w-[86%] will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                            <div className="relative flex h-[clamp(3.75rem,6.7dvh,4.5rem)] items-center justify-center px-10">
                                <span aria-hidden className="absolute inset-0 bg-field/32" style={{ transform: `skewX(-${ROADMAP_SKEW_DEG}deg)` }}/>
                                <span className="relative truncate text-[clamp(.95rem,1.2vw,1.4375rem)] font-bold text-[#fff6fc]">
                                    フェーズ {phase.position}：{stripTrailingPeriods( phase.title )}
                                </span>
                                <PhaseCornerIcon status="confirmed" className="absolute -top-3 -right-2"/>
                            </div>
                        </div>
                    </div>
                ) ) }

                {/* Editable proposed phases */}
                { phases.map( ( phase, index ) => {
                    const expanded = index === expandedIndex;
                    const st = statusFor( index );
                    const isEdited = edited[ index ];
                    const scoreEntry = isEdited && scored[ index ]?.key === keys[ index ] ? scored[ index ].item : null;
                    const canConfirm = Boolean( tokens[ index ] ) && !busy && scoringIndex === null;
                    const needsCheck = isEdited && !scoreEntry;
                    const label = initial ? `フェーズ ${index + 1}` : `フェーズ ${phaseOffset + index + 1}　新規`;

                    return (
                        <div key={index} className="flex w-full flex-col items-center">
                            { ( index > 0 || ( !initial && existingPhases.length > 0 ) ) && (
                                <div data-phase-item className="will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                                    <RoadmapConnector className="h-[clamp(2.25rem,6dvh,4.75rem)]"/>
                                </div>
                            ) }
                            <div
                                data-phase-item
                                className={cn( "relative will-change-transform transition-[width] duration-200", expanded ? "w-full" : "w-[86%]" )}
                                style={{ transform: "translateX(var(--sx, 0px))" }}
                            >
                                { expanded ? (
                                    <div className="relative flex flex-col px-[clamp(2.5rem,4.2vw,4.25rem)] py-[clamp(1rem,2.2dvh,1.6rem)]">
                                        <span aria-hidden className="absolute inset-0 border-2 border-teal bg-field/40" style={{ transform: `skewX(-${ROADMAP_SKEW_DEG}deg)` }}/>
                                        <PhaseCornerIcon status={st.icon} className="absolute -top-3 right-0 z-10"/>

                                        <p className="relative ml-[clamp(1.25rem,2.4vw,2.75rem)] text-[clamp(.85rem,.95vw,1.125rem)] font-medium text-[#e6cada]">
                                            {label}
                                        </p>

                                        {/* Diagonal scrolling fields matching `Phase fields scroll` (`2167:4041`) */}
                                        <div
                                            className="relative mt-2 h-[clamp(15rem,30dvh,20.5rem)] overflow-x-clip overflow-y-auto overscroll-contain pr-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,black_88%,transparent)]"
                                            style={{ transform: `skewX(-${ROADMAP_SKEW_DEG}deg)` }}
                                        >
                                            <div className="px-4 py-1" style={{ transform: `skewX(${ROADMAP_SKEW_DEG}deg)` }}>
                                                <PhaseFields value={phase} disabled={busy || scoringIndex === index} appearance="angled" onChange={next => updatePhase( index, next )}/>
                                                { scoreEntry && <ScoreCard score={scoreEntry} className="mt-4"/> }
                                            </div>
                                        </div>

                                        <div className="relative mt-2 flex flex-wrap items-center justify-between gap-2">
                                            <p className={cn( "text-[clamp(.82rem,.9vw,1.0625rem)] font-medium", st.tone )}>{st.text}</p>
                                            { remaining !== null && <span className="text-[11px] text-white/60">今日のAI確認の残り：{remaining}回</span> }
                                        </div>

                                        { expired && (
                                            <div role="alert" className="relative mt-2 flex flex-wrap items-center gap-3 text-xs">
                                                <span className="text-destructive">提案の有効期限が切れました</span>
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => onRevise( "先ほどの提案の有効期限が切れました。同じ内容で、もう一度提案してください。" )}
                                                    className="cursor-pointer bg-dark px-3 py-1 font-medium text-white hover:bg-deep"
                                                >
                                                    もう一度提案を依頼
                                                </button>
                                            </div>
                                        ) }

                                        { error && <p role="alert" className="relative mt-1.5 text-xs text-destructive">{error}</p> }

                                        <div className="relative mt-3 flex gap-4">
                                            <button
                                                type="button"
                                                disabled={!needsCheck || busy || scoringIndex !== null || remaining === 0}
                                                onClick={() => void scoreOne( index )}
                                                className="flex h-12 flex-[1.9] cursor-pointer items-center justify-center bg-dark text-[clamp(.9rem,1.04vw,1.25rem)] font-medium text-white transition-opacity hover:bg-deep disabled:cursor-not-allowed disabled:opacity-45"
                                            >
                                                { scoringIndex === index ? "チェック中…" : "AIにチェックを依頼" }
                                            </button>
                                            <button
                                                type="button"
                                                disabled={!canConfirm}
                                                onClick={() => confirmPhase( index )}
                                                className="flex h-12 flex-1 cursor-pointer items-center justify-center bg-teal text-[clamp(.9rem,1.04vw,1.25rem)] font-medium text-white transition-opacity hover:bg-teal/85 disabled:cursor-not-allowed disabled:opacity-38"
                                            >
                                                { busy ? "反映中…" : confirmed[ index ] ? "確定済み" : "確定" }
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setExpandedIndex( index )}
                                        className="group relative flex h-[clamp(3.75rem,6.7dvh,4.5rem)] w-full cursor-pointer items-center justify-center px-10 outline-none"
                                    >
                                        <span aria-hidden className="absolute inset-0 bg-field/32 transition-colors group-hover:bg-field/45 group-focus-visible:ring-3 group-focus-visible:ring-ring/50" style={{ transform: `skewX(-${ROADMAP_SKEW_DEG}deg)` }}/>
                                        <span className="relative truncate text-[clamp(.95rem,1.2vw,1.4375rem)] font-bold text-[#fff6fc]">
                                            {stripTrailingPeriods( phase.title || label )}
                                        </span>
                                        <PhaseCornerIcon status={st.icon} className="absolute -top-3 -right-2"/>
                                    </button>
                                ) }
                            </div>
                        </div>
                    );
                } ) }

                {/* Modify operations (skip / delete / move / restore / edit) */}
                { !initial && draft.operations.length > 0 && (
                    <div data-phase-item className="mt-5 w-[86%] will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                        <div className="grid gap-3 rounded-[10px] border border-line bg-panel/90 p-4">
                            <p className="text-xs font-semibold text-white/85">変更内容</p>
                            <RoadmapOperations operations={draft.operations} upcoming={draft.upcoming}/>
                            { modifyOnly && (
                                <button
                                    type="button"
                                    disabled={busy || !allTokensReady}
                                    onClick={() => void submitProposal( [] )}
                                    className="flex h-11 w-full cursor-pointer items-center justify-center bg-teal text-sm font-semibold text-white hover:bg-teal/85 disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                    { busy ? "反映中…" : "承認してロードマップに反映" }
                                </button>
                            ) }
                        </div>
                    </div>
                ) }

                {/* Subtle reject control */}
                <div data-phase-item className="mt-4 flex items-center gap-4 will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => onFinish( false )}
                        className="cursor-pointer text-xs text-white/55 underline underline-offset-4 hover:text-white disabled:opacity-40"
                    >
                        この提案を却下
                    </button>
                </div>
            </div>
        </div>
    );

}
