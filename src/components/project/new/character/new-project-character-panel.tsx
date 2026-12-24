"use client";

import { handlePickCharacter } from "@/app/project/new/clientActions";
import { getNewProjectValueAtomValue } from "@/atoms/new_project_atom";
import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import { isLoadingAtom } from "@/components/miscellaneous/loading-overlay";
import RiveCharacter, { type RiveCharacterHandle } from "@/components/rive/rive-character";
import { characterThumbnail, DEFAULT_RIVE_STAGE_LEVELS } from "@/lib/character/level";
import { FOOD_BY_KEY, itemImage } from "@/lib/inventory/catalog";
import { cn } from "@/lib/utils";
import { useAtom } from "jotai";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWizardCancel, WizardBackButton, WizardCloseButton, WizardLogo } from "../wizard-chrome";

/** Smallest gap between two dots, in % of the line (matching `CharacterGrowthStep`). */
const MIN_GAP = 12.5;

function stagePositions( levels: number[] ): number[] {

    const first = levels[ 0 ];
    const last = levels[ levels.length - 1 ];
    const span = Math.max( 1, last - first );
    const raw = levels.map( lv => ( ( lv - first ) / span ) * 100 );

    const out: number[] = [];
    raw.forEach( ( p, i ) => out.push( i === 0 ? 0 : Math.max( p, out[ i - 1 ] + MIN_GAP ) ) );

    const end = out[ out.length - 1 ];
    return end > 100 ? out.map( p => ( p / end ) * 100 ) : out;

}

type FoodRow = { key: string; kind: "preferred" | "disliked" };

/**
 * Figma `Page / Setup / ChooseCharacter` (2009:8872):
 * left vertical pill (4 recommended characters + disabled catalog grid), center Rive preview + interactive
 * evolution timeline + catalog name watermark, right diagonal panel with name, description, 4 food preference
 * boxes (arranged like FullInventory) and dark 次へ button.
 */
const NewProjectCharacterPanel = ( { characters }: { characters: CharacterSummary[] | null } ) => {

    const list = useMemo( () => characters ?? [], [ characters ] );
    const router = useRouter();
    const riveRef = useRef<RiveCharacterHandle>( null );

    const [ pickedId, setPickedId ] = useState<number>( () => list[ 0 ]?.id ?? 1 );
    const [ previewLevel, setPreviewLevel ] = useState<number>( 1 );
    const [ isLoading, setIsLoading ] = useAtom( isLoadingAtom );

    // Restore picked character when returning via `< 前へ` from Details
    useEffect( () => {

        const savedId = getNewProjectValueAtomValue().character_id;
        if( savedId !== undefined && list.some( c => c.id === savedId ) ) {
            setPickedId( savedId );
        }

    }, [ list ] );

    useEffect( () => () => setIsLoading( false ), [ setIsLoading ] );

    const selected = list.find( c => c.id === pickedId ) ?? list[ 0 ];

    const stageLevels = useMemo( () => {

        const raw = selected?.rive_stage_levels?.length ? selected.rive_stage_levels : [ ...DEFAULT_RIVE_STAGE_LEVELS ];
        const sorted = [ ...raw ].filter( Number.isFinite ).sort( ( a, b ) => a - b );
        return sorted.length ? sorted : [ ...DEFAULT_RIVE_STAGE_LEVELS ];

    }, [ selected ] );

    const positions = useMemo( () => stagePositions( stageLevels ), [ stageLevels ] );
    const activeStageIndex = Math.max( 0, stageLevels.reduce( ( best, lv, i ) => previewLevel >= lv ? i : best, 0 ) );
    const donePercent = positions[ activeStageIndex ] ?? 0;

    const foodRows: FoodRow[] = useMemo( () => {

        if( !selected ) return [];
        return [
            ...( selected.preferred_foods ?? [] ).map( key => ( { key, kind: "preferred" as const } ) ),
            ...( selected.disliked_foods ?? [] ).map( key => ( { key, kind: "disliked" as const } ) ),
        ];

    }, [ selected ] );

    const onSelectCharacter = ( char: CharacterSummary ) => {

        setPickedId( char.id );
        const firstStage = char.rive_stage_levels?.length
            ? Math.min( ...char.rive_stage_levels.filter( Number.isFinite ) )
            : DEFAULT_RIVE_STAGE_LEVELS[ 0 ];
        setPreviewLevel( Number.isFinite( firstStage ) ? firstStage : 1 );

    };

    const handleSubmit = async () => {

        if( !selected || isLoading ) return;
        setIsLoading( true );
        await handlePickCharacter( selected.id, selected.name );

    };

    const onCancel = useWizardCancel();

    if( !selected ) return null;

    return (
        <ProjectScene>

            <WizardLogo onClick={onCancel}/>
            <WizardCloseButton onClick={onCancel}/>
            <WizardBackButton onClick={() => router.push( "/project/new/goal" )}/>

            {/* Top heading over the left plum area (verbatim per Figma & user decision) */}
            <p className="pointer-events-none absolute top-[clamp(1.25rem,5.65dvh,3.8rem)] left-[34vw] z-10 w-[clamp(16rem,20.5vw,24.5rem)] -translate-x-1/2 text-center text-[clamp(1rem,1.25vw,1.5rem)] leading-snug font-medium text-white">
                達成するまでの仲間のキャラクター選びましょう！
            </p>

            {/* Left vertical character selector pill (Figma `SELECTION` 2009:8875) */}
            <aside
                aria-label="おすすめのキャラクター"
                className="absolute top-1/2 left-[clamp(1rem,5.05vw,6.0625rem)] z-10 flex w-[clamp(5.25rem,8.96vw,10.75rem)] -translate-y-1/2 flex-col items-center gap-[clamp(.75rem,1.8dvh,1.25rem)] rounded-full bg-panel py-[clamp(1.25rem,2.6dvh,2.25rem)]"
            >
                { list.slice( 0, 4 ).map( char => {

                    const isSelected = char.id === selected.id;

                    return (
                        <button
                            key={char.id}
                            type="button"
                            onClick={() => onSelectCharacter( char )}
                            aria-label={char.name}
                            aria-pressed={isSelected}
                            title={char.name}
                            className={cn(
                                "relative size-[clamp(3.5rem,5.83vw,7rem)] shrink-0 cursor-pointer overflow-hidden rounded-full bg-selected outline-none transition-all focus-visible:ring-3 focus-visible:ring-teal",
                                isSelected
                                    ? "ring-[clamp(3px,0.32vw,5px)] ring-teal"
                                    : "opacity-80 hover:opacity-100",
                            )}
                        >
                            <Image
                                src={characterThumbnail( char )}
                                alt={char.name}
                                fill
                                sizes="112px"
                                className="object-cover object-top"
                            />
                        </button>
                    );

                } ) }

                {/* Catalog grid button (disabled for now: future full character catalog dialog) */}
                <button
                    type="button"
                    disabled
                    aria-label="すべてのキャラクターを見る（準備中）"
                    title="準備中です"
                    className="mt-[clamp(.25rem,1dvh,.75rem)] flex size-[clamp(2.5rem,3.65vw,4.375rem)] shrink-0 cursor-not-allowed items-center justify-center rounded-full bg-selected opacity-75"
                >
                    <span aria-hidden className="grid grid-cols-2 gap-[clamp(3px,0.22vw,4px)]">
                        <span className="size-[clamp(.5rem,.83vw,1rem)] rounded-[4px] bg-white/37"/>
                        <span className="size-[clamp(.5rem,.83vw,1rem)] rounded-[4px] bg-white/37"/>
                        <span className="size-[clamp(.5rem,.83vw,1rem)] rounded-[4px] bg-white/37"/>
                        <span className="size-[clamp(.5rem,.83vw,1rem)] rounded-[4px] bg-white/37"/>
                    </span>
                </button>
            </aside>

            {/* Center character stage: catalog name watermark + Rive + interactive evolution timeline */}
            <section
                aria-label="キャラクタープレビュー"
                className="absolute inset-y-0 left-[clamp(7rem,14.5vw,17.5rem)] z-1 flex w-[clamp(20rem,39vw,46.5rem)] flex-col items-center justify-center"
            >
                <p
                    aria-hidden
                    className="pointer-events-none absolute top-[24.9dvh] left-1/2 z-0 -translate-x-1/2 leading-none font-black tracking-[0.03em] whitespace-nowrap text-white/14 select-none [text-shadow:.73vw_.63vw_.21vw_#00000014]"
                    style={{ fontSize: `min(11.25vw, ${42 / Math.max( 1, [ ...selected.name ].length )}vw)` }}
                >
                    {selected.name}
                </p>

                <RiveCharacter
                    key={`choose-rive-${selected.id}`}
                    ref={riveRef}
                    character={{ rive_model: selected.rive_model, rive_stage_levels: stageLevels }}
                    level={previewLevel}
                    onMouseDown={() => riveRef.current?.react( Math.random() < 0.5 ? "happy" : "encouraged" )}
                    className="relative z-1 size-[min(56dvh,32vw)] cursor-pointer"
                />

                {/* Interactive growth-stage preview bar (Figma `GROWTH` 2009:8897) */}
                <div
                    role="group"
                    aria-label="成長段階プレビュー"
                    className="relative z-1 mt-[clamp(1.25rem,3.5dvh,2.5rem)] h-[clamp(1.75rem,2.03vw,2.4375rem)] w-[min(21.2vw,40dvh)]"
                >
                    <div aria-hidden className="absolute top-1/2 right-0 left-0 h-0 -translate-y-1/2 border-t-[3px] border-dashed border-white/55"/>
                    <div
                        aria-hidden
                        className="absolute top-1/2 left-0 h-[3px] -translate-y-1/2 rounded-full bg-teal transition-[width] duration-300 motion-reduce:transition-none"
                        style={{ width: `${donePercent}%` }}
                    />

                    { stageLevels.map( ( lv, i ) => {

                        const active = i === activeStageIndex;

                        return (
                            <button
                                key={lv}
                                type="button"
                                onClick={() => setPreviewLevel( lv )}
                                aria-label={`レベル${lv}の姿をプレビュー`}
                                aria-pressed={active}
                                style={{ left: `${positions[ i ]}%` }}
                                className={cn(
                                    "absolute top-1/2 flex aspect-square h-full -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[clamp(.7rem,.83vw,1rem)] leading-none font-black text-white tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-teal",
                                    active ? "border-2 border-teal bg-dark" : "bg-panel hover:bg-selected",
                                )}
                            >
                                {lv}
                            </button>
                        );

                    } ) }
                </div>
            </section>

            {/* Right diagonal panel (Figma `Rectangle 27` 2009:8887) */}
            <TrapeziumPanel
                shape="wizardRight"
                contentClassName="flex flex-col justify-between pt-[clamp(4.5rem,13.5dvh,9rem)] pb-[clamp(2rem,5.5dvh,3.75rem)] pl-[clamp(1.5rem,4.1vw,5rem)] pr-[clamp(2rem,5vw,6rem)]"
            >
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                    <div className="flex flex-col gap-1">
                        { selected.group && (
                            <span className="text-[clamp(.75rem,.83vw,1rem)] font-medium text-white/60">
                                {selected.group}
                            </span>
                        ) }
                        <h1 className="text-[clamp(2.25rem,4.6vw,5.5rem)] leading-[1.05] font-semibold tracking-[0.03em] text-white">
                            {selected.name}
                        </h1>
                    </div>

                    <p className="mt-[clamp(1rem,2.6dvh,2rem)] text-[clamp(.95rem,1.25vw,1.5rem)] leading-[1.4] font-semibold tracking-[0.03em] text-white">
                        {selected.description}
                    </p>

                    {/* 4 content boxes for preferred & disliked foods (arranged like FullInventory ResourceRow) */}
                    <ul
                        aria-label="食べ物の好み"
                        className="mt-[clamp(1.25rem,3.4dvh,2.5rem)] flex flex-col gap-[clamp(.65rem,2.4dvh,1.75rem)]"
                    >
                        { foodRows.map( row => {

                            const food = FOOD_BY_KEY.get( row.key );
                            const name = food?.name ?? row.key;
                            const isPreferred = row.kind === "preferred";

                            return (
                                <li
                                    key={`${row.kind}-${row.key}`}
                                    className="flex h-[clamp(2.75rem,5.65dvh,3.8125rem)] w-full shrink-0 items-center justify-between gap-3 bg-surface-row px-3.5"
                                >
                                    <span className="flex min-w-0 items-center gap-2.5">
                                        <span className="flex size-[clamp(1.75rem,1.77vw,2.125rem)] shrink-0 items-center justify-center bg-selected">
                                            <Image src={itemImage( "food", row.key )} alt="" width={34} height={34} className="size-full object-contain"/>
                                        </span>
                                        <span className="truncate text-[clamp(.85rem,.94vw,1.125rem)] font-medium text-white">{name}</span>
                                    </span>

                                    <span className={cn( "shrink-0 text-[clamp(.75rem,.83vw,1rem)] font-semibold", isPreferred ? "text-teal" : "text-rose" )}>
                                        { isPreferred ? "好物" : "苦手" }
                                    </span>
                                </li>
                            );

                        } ) }
                    </ul>

                </div>

                {/* Dark 次へ button (Figma `START` 2009:8914) */}
                <div className="mt-[clamp(1rem,2.5dvh,2rem)] flex shrink-0 justify-end">
                    <button
                        type="button"
                        disabled={!!isLoading}
                        onClick={handleSubmit}
                        className="flex h-[clamp(3.25rem,7.68dvh,5.1875rem)] w-[clamp(9.5rem,12.6vw,15.125rem)] cursor-pointer items-center justify-center bg-dark text-[clamp(1.1rem,1.25vw,1.5rem)] font-medium text-white outline-none transition-colors hover:bg-deep focus-visible:ring-2 focus-visible:ring-teal disabled:pointer-events-none disabled:opacity-50"
                    >
                        { isLoading ? "送信中..." : "次へ" }
                    </button>
                </div>

            </TrapeziumPanel>

        </ProjectScene>
    );

};

export default NewProjectCharacterPanel;
