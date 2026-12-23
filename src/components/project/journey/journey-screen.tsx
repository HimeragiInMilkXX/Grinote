"use client";

import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import type { JourneyCard } from "@/lib/journey/card";
import { cn } from "@/lib/utils";
import { Footprints, Gift, FileUp } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/** tan of the slanted edge of the trapezium (≈11.4°): cards shift left by this much per pixel they sit lower. */
const SLANT = 0.2;

export type JourneyTile = { label: string; value: string };

type Props = {
    cards: JourneyCard[];
    /** the `タスク詳細` page of each record (rendered on the server) */
    details: Record<number, ReactNode>;
    tiles: JourneyTile[];
    /** scope tabs, phase notices, pending-report notice… (unsolved in Figma: kept on page 1) */
    overviewExtra?: ReactNode;
};

const CHIP: Record<JourneyCard[ "chip" ][ "kind" ], string> = {
    legacy: "bg-field text-white",
    empty: "bg-destructive text-white",
    no_ai: "bg-highlight text-deep",
    score: "bg-teal text-white",
};

const SCORE_TONE = { high: "bg-teal text-white", mid: "bg-highlight text-deep", low: "bg-[#ff9a5a] text-deep" } as const;

/**
 * Figma `Page / Project / Journey`: the completed tasks as slanted cards that follow the diagonal while they scroll, and on the
 * trapezium two pages: `概要` (the totals) and `タスク詳細` (the card you picked).
 */
export default function JourneyScreen( { cards, details, tiles, overviewExtra }: Props ) {

    const [ page, setPage ] = useState<1 | 2>( 1 );
    const [ selectedId, setSelectedId ] = useState<number | null>( null );
    const listRef = useRef<HTMLUListElement>( null );
    const scrollerRef = useRef<HTMLDivElement>( null );

    // Every card sits on the diagonal: its offset follows its height on screen, so the cards slide along the slant while scrolling.
    const place = useCallback( () => {

        const scroller = scrollerRef.current;
        const list = listRef.current;
        if( !scroller || !list ) return;

        const box = scroller.getBoundingClientRect();
        const mid = box.top + box.height / 2;

        list.querySelectorAll<HTMLElement>( "[data-card]" ).forEach( card => {
            const r = card.getBoundingClientRect();
            card.style.setProperty( "--sx", `${ -( r.top + r.height / 2 - mid ) * SLANT }px` );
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

    }, [ place, cards.length ] );

    const select = ( id: number ) => { setSelectedId( id ); setPage( 2 ); };

    // the selected card grows, so every card below it moves: put them back on the diagonal
    useEffect( () => { place(); }, [ selectedId, place ] );

    const showDetails = () => {

        if( selectedId === null && cards.length > 0 ) setSelectedId( cards[ 0 ].recordId );
        setPage( 2 );

    };

    const shown = selectedId !== null && details[ selectedId ] ? selectedId : null;

    return (

        <ProjectScene>

            {/* the watermark of the screen */}
            <p aria-hidden className="pointer-events-none absolute top-[44%] left-[30%] -translate-x-1/2 -translate-y-1/2 text-[11vw] leading-none font-black tracking-[0.03em] whitespace-nowrap text-white/12 select-none [text-shadow:0.4vw_0.35vw_0.2vw_#00000014]">JOURNEY</p>

            {/* the cards: a scroller whose cards follow the diagonal, faded at the top and bottom */}
            <div ref={scrollerRef} className="absolute inset-y-0 left-0 w-[64%] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent,black_9%,black_91%,transparent)]">

                <ul ref={listRef} className="ml-[max(var(--nav-gutter),21vw)] flex w-[min(33vw,40rem)] flex-col gap-[clamp(.75rem,2dvh,1.5rem)] py-[22dvh]" aria-label="完了したタスク">

                    { cards.length === 0 && Array.from( { length: 7 }, ( _, i ) => (
                        <li key={i} data-card aria-hidden className="relative h-[clamp(5rem,12dvh,8rem)] will-change-transform" style={{ transform: "translateX(var(--sx, 0px))" }}>
                            <span className="absolute inset-0 -skew-x-[11.4deg] border-2 border-dashed border-white/85"/>
                        </li>
                    ) ) }

                    { cards.map( card => {

                        const selected = card.recordId === shown;

                        return (

                            <li key={card.recordId} data-card className={cn( "relative will-change-transform transition-[margin] duration-200 motion-reduce:transition-none", selected && "-mx-[3.6%]" )} style={{ transform: "translateX(var(--sx, 0px))" }}>

                                <button type="button" onClick={() => select( card.recordId )} aria-pressed={selected} className="group relative block w-full cursor-pointer text-left outline-none">

                                    <span aria-hidden className={cn( "absolute inset-0 -skew-x-[11.4deg] border-2 transition-colors group-focus-visible:ring-3 group-focus-visible:ring-ring/50", selected ? "border-teal bg-field/85" : "border-transparent bg-field/45 group-hover:bg-field/60" )}/>

                                    <span className={cn( "relative flex flex-col gap-1 px-[clamp(1.75rem,3.2vw,3.5rem)] transition-[padding] duration-200 motion-reduce:transition-none", selected ? "py-[clamp(1rem,3.2dvh,2.25rem)]" : "py-[clamp(.75rem,1.6dvh,1.25rem)]" )}>

                                        <span className={cn( "flex items-center justify-between gap-2 text-white/85", selected ? "text-[clamp(.72rem,.89vw,1.05rem)]" : "text-[clamp(.65rem,.8vw,.95rem)]" )}>
                                            <span className="tabular-nums">{ card.when }</span>
                                            <span className="flex shrink-0 items-center gap-2">
                                                { card.lootCount > 0 && <span className="inline-flex items-center gap-0.5 text-white/70" title="獲得したアイテム"><Gift className="size-3"/>{ card.lootCount }</span> }
                                                { card.evidenceCount > 0 && <span className="inline-flex items-center gap-0.5 text-white/70" title="証拠"><FileUp className="size-3"/>{ card.evidenceCount }</span> }
                                                <span className={cn( "rounded-full px-2 py-px text-[0.9em] font-bold", card.chip.kind === "score" && card.chip.tone ? SCORE_TONE[ card.chip.tone ] : CHIP[ card.chip.kind ] )}>{ card.chip.label }</span>
                                                <span className="font-bold text-teal tabular-nums">+{ card.xp } XP</span>
                                            </span>
                                        </span>

                                        <span className={cn( "line-clamp-2 leading-tight font-semibold wrap-anywhere", selected ? "text-[clamp(1.17rem,1.6vw,2rem)]" : "text-[clamp(1.05rem,1.45vw,1.8rem)]" )}>
                                            { card.title }
                                            { card.spontaneous && <span className="ml-2 align-middle rounded-full bg-highlight px-1.5 py-px text-[0.45em] font-bold text-deep">単発</span> }
                                        </span>

                                        <span className={cn( "flex flex-wrap gap-x-3 gap-y-0.5 text-white/75", selected ? "text-[clamp(.67rem,.83vw,1rem)]" : "text-[clamp(.6rem,.75vw,.9rem)]" )}>
                                            { card.phaseTitle && <span>フェーズ：{ card.phaseTitle }</span> }
                                            { card.facts.map( f => <span key={f}>{f}</span> ) }
                                        </span>

                                        { card.line && <span className={cn( "line-clamp-2 text-white/90", selected ? "text-[clamp(.78rem,.94vw,1.1rem)]" : "text-[clamp(.7rem,.85vw,1rem)]" )}>{ card.line }</span> }

                                    </span>

                                </button>

                            </li>

                        );

                    } ) }

                </ul>

            </div>

            <TrapeziumPanel shape="narrow" contentClassName="min-h-0">

                <div className="flex h-full min-h-0 flex-col pt-[11dvh] pr-[5vw] pb-[13dvh] pl-[2.4vw]">

                    <h1 className="shrink-0 text-right text-[clamp(1.75rem,2.5vw,3rem)] leading-tight font-medium text-white"> ジャーニー </h1>

                    <div className="mt-[2.4dvh] min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                        { page === 1 ? (

                            <div className="flex flex-col gap-4 pb-4 text-left">

                                <h2 className="text-[clamp(1.1rem,1.25vw,1.5rem)] font-medium">概要</h2>

                                <div className="grid grid-cols-2 gap-[clamp(.5rem,.9vw,1rem)]">
                                    { tiles.map( t => (
                                        <div key={t.label} className="flex flex-col gap-1 rounded-lg border border-field/60 bg-field/15 px-[clamp(.75rem,1vw,1.25rem)] py-[clamp(.6rem,1.4dvh,1rem)]">
                                            <span className="text-[clamp(.7rem,.85vw,1rem)] text-white/80">{ t.label }</span>
                                            <span className="text-[clamp(1.25rem,1.9vw,2.25rem)] leading-tight font-bold tabular-nums">{ t.value }</span>
                                        </div>
                                    ) ) }
                                </div>

                                { overviewExtra }

                            </div>

                        ) : shown !== null ? details[ shown ] : (

                            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                                <Footprints aria-hidden className="size-7 text-[#e7a8d0]"/>
                                <p className="text-[clamp(1rem,1.15vw,1.4rem)] font-bold">まだ完了したタスクはありません</p>
                                <p className="text-[clamp(.75rem,.85vw,1rem)] text-white/70">タスクを完了してレポートを確定すると、ここに振り返りや獲得XPの記録が追加されます</p>
                            </div>

                        ) }

                    </div>

                    <nav aria-label="ページ" className="mt-3 flex shrink-0 items-center justify-between border-t border-field/50 pt-3 text-[clamp(.65rem,.8vw,.95rem)] select-none">
                        <button type="button" onClick={() => setPage( 1 )} disabled={page === 1} className="cursor-pointer text-white/65 outline-none hover:text-white focus-visible:text-white disabled:pointer-events-none disabled:opacity-45">‹ 概要</button>
                        <span className="font-bold tabular-nums" aria-live="polite">{page} / 2</span>
                        <button type="button" onClick={showDetails} disabled={page === 2} className="cursor-pointer font-medium outline-none hover:text-teal focus-visible:text-teal disabled:pointer-events-none disabled:opacity-45">タスク詳細 ›</button>
                    </nav>

                </div>

            </TrapeziumPanel>

        </ProjectScene>

    );

}
