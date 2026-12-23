"use client";

import { ENHANCEMENTS, FOODS, INGREDIENTS, itemImage, RARITY_LABEL, type ItemKind } from "@/lib/inventory/catalog";
import { INVENTORY_CONFIG } from "@/lib/inventory/config";
import type { InventoryView } from "@/lib/inventory/data";
import { enhancementBlock } from "@/lib/inventory/effects";
import { INVENTORY_ERROR_MESSAGES } from "@/lib/inventory/errors";
import { previewNextUnit } from "@/lib/inventory/feeding";
import { PREFERENCE_LABEL, preferenceOf, quantityOf, type Preference } from "@/lib/inventory/state";
import { cn } from "@/lib/utils";
import { Lock } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import type { FeedTarget } from "@/components/inventory/feed-dialogs";

/** The three categories, in the order of the stepper (docs/ui-migration.md Q83). */
export const RESOURCE_CATEGORIES = [
    { id: "food", label: "基本の食べ物" },
    { id: "ingredient", label: "補助食材" },
    { id: "enhancement", label: "強化アイテム" },
] as const;

type CategoryId = typeof RESOURCE_CATEGORIES[ number ][ "id" ];

const PREFERENCE_TONE: Record<Preference, string> = { preferred: "text-teal", neutral: "text-white/55", disliked: "text-rose" };

/** Figma `Resource / …` row (61px): item icon, name, ×quantity, a note and the action. The whole row opens the item's dialog. */
function ResourceRow( { kind, itemKey, name, quantity, max, note, noteClassName, actionLabel, disabled, onOpen }: {
    kind: ItemKind;
    itemKey: string;
    name: string;
    quantity: number;
    max?: number;
    note?: string;
    noteClassName?: string;
    actionLabel: string;
    /** nothing to give: dimmed, the action looks off (the row still opens the details) */
    disabled: boolean;
    onOpen: () => void;
} ) {

    return (
        <button type="button" onClick={onOpen} title={ note ? `${name} ${note}` : name }
            className={cn( "flex h-[5.65dvh] min-h-12 w-full shrink-0 cursor-pointer items-center justify-between gap-3 overflow-hidden bg-surface-row px-3.5 text-left outline-none transition-colors hover:bg-surface-control focus-visible:ring-2 focus-visible:ring-teal", disabled && "opacity-60" )}>

            <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-[clamp(1.75rem,1.77vw,2.125rem)] shrink-0 items-center justify-center bg-selected">
                    <Image src={itemImage( kind, itemKey )} alt="" width={34} height={34} className={cn( "size-full object-contain", quantity <= 0 && "grayscale" )}/>
                </span>
                <span className="truncate text-[clamp(.8rem,.83vw,1rem)] font-medium text-white">{name}</span>
                <span className="shrink-0 text-[clamp(.7rem,.73vw,.875rem)] font-semibold text-teal tabular-nums">×{quantity}{ max !== undefined && <span className="text-white/55"> / {max}</span> }</span>
                { note && <span className={cn( "truncate text-[clamp(.625rem,.625vw,.75rem)]", noteClassName ?? "text-white/55" )}>{note}</span> }
            </span>

            <span aria-hidden className={cn( "shrink-0 bg-teal px-[18px] py-2 text-[clamp(.7rem,.68vw,.8125rem)] font-bold text-white", disabled && "bg-teal/45" )}>{actionLabel}</span>

        </button>
    );

}

/** Figma `Card / LockedEnhancement`: an enhancement whose discovery isn't found yet. */
function LockedRow( { name, quantity, max, onOpen }: { name: string; quantity: number; max: number; onOpen: () => void } ) {

    return (
        <button type="button" onClick={onOpen}
            className="flex h-[5.65dvh] min-h-12 w-full shrink-0 cursor-pointer items-center justify-between gap-3 overflow-hidden bg-selected px-3 text-left outline-none transition-colors hover:bg-selected/70 focus-visible:ring-2 focus-visible:ring-teal">
            <span className="flex min-w-0 flex-col gap-0.5">
                <span className="flex items-center gap-1.5 truncate text-[clamp(.75rem,.68vw,.8125rem)] font-semibold text-white/65"><Lock aria-hidden className="size-3.5 shrink-0"/>{name}（未発見）</span>
                <span className="truncate text-[clamp(.625rem,.57vw,.6875rem)] text-white/45">対応する発見がまだないため使えません（保管）</span>
            </span>
            <span className="shrink-0 text-[clamp(.625rem,.57vw,.6875rem)] font-medium text-white/55 tabular-nums">所持 {quantity} / {max}</span>
        </button>
    );

}

/**
 * Figma `RESOURCES` + `Navigation / ResourceCategoryStepper`: one category at a time (基本の食べ物 → 補助食材 → 強化アイテム),
 * as rows in a scrolling 328px box, with the previous / next category under it (← / → keys step too).
 */
export default function ResourcePanel( { view, onFeed, onEnhancement }: { view: InventoryView; onFeed: ( target: FeedTarget ) => void; onEnhancement: ( key: string ) => void } ) {

    const [ index, setIndex ] = useState( 0 );
    const { state, prefs } = view;

    useEffect( () => {

        const onKey = ( event: KeyboardEvent ) => {

            if( event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ) return;
            if( event.key !== "ArrowLeft" && event.key !== "ArrowRight" ) return;

            const target = event.target as HTMLElement | null;
            if( target?.closest( "input, textarea, select, [contenteditable='true'], [role='slider'], [role='dialog']" ) ) return;
            if( document.querySelector( "[role='dialog']" ) ) return;

            setIndex( i => Math.min( RESOURCE_CATEGORIES.length - 1, Math.max( 0, i + ( event.key === "ArrowRight" ? 1 : -1 ) ) ) );

        };

        window.addEventListener( "keydown", onKey );
        return () => window.removeEventListener( "keydown", onKey );

    }, [] );

    const current = RESOURCE_CATEGORIES[ index ];
    const prev = RESOURCE_CATEGORIES[ index - 1 ];
    const next = RESOURCE_CATEGORIES[ index + 1 ];
    const id: CategoryId = current.id;

    return (
        <>

            <section aria-label="リソース" className="flex w-full flex-col items-end gap-[1.7dvh]">

                <h2 className="text-[clamp(1.1rem,1.25vw,1.5rem)] leading-[1.2] font-extralight whitespace-nowrap text-white">ー リソース</h2>

                <ul aria-label={current.label} className="flex h-[30.4dvh] min-h-52 w-full flex-col gap-[2.2dvh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                    { id === "food" && FOODS.map( f => {
                        const qty = quantityOf( state, f.key );
                        const pref = preferenceOf( prefs, f.key );
                        const unit = previewNextUnit( state, { kind: "food", key: f.key }, prefs );
                        return (
                            <li key={f.key} className="contents">
                                <ResourceRow kind="food" itemKey={f.key} name={f.name} quantity={qty} actionLabel="あげる" disabled={qty < 1}
                                    note={`${PREFERENCE_LABEL[ pref ]}・+${unit?.xp ?? 0} XP`} noteClassName={PREFERENCE_TONE[ pref ]}
                                    onOpen={() => onFeed( { kind: "food", key: f.key } )}/>
                            </li>
                        );
                    } ) }

                    { id === "ingredient" && INGREDIENTS.map( ing => {
                        const qty = quantityOf( state, ing.key );
                        return (
                            <li key={ing.key} className="contents">
                                <ResourceRow kind="ingredient" itemKey={ing.key} name={ing.name} quantity={qty} actionLabel="あげる" disabled={qty < 1}
                                    note={`+${INVENTORY_CONFIG.ingredientXp} XP`}
                                    onOpen={() => onFeed( { kind: "ingredient", key: ing.key } )}/>
                            </li>
                        );
                    } ) }

                    { id === "enhancement" && ENHANCEMENTS.map( e => {
                        const qty = quantityOf( state, e.key );
                        const locked = !state.discoveries.includes( e.discovery );
                        if( locked ) return <li key={e.key} className="contents"><LockedRow name={e.name} quantity={qty} max={e.maxHold} onOpen={() => onEnhancement( e.key )}/></li>;
                        const block = enhancementBlock( state, e.key, view.streak, { ignoreStock: true } );
                        return (
                            <li key={e.key} className="contents">
                                <ResourceRow kind="enhancement" itemKey={e.key} name={e.name} quantity={qty} max={e.maxHold} actionLabel="使う" disabled={qty < 1}
                                    note={ block ? INVENTORY_ERROR_MESSAGES[ block ] : RARITY_LABEL[ e.rarity ] } noteClassName={ block ? "text-white/45" : e.rarity === "rare" ? "text-amber" : "text-white/55" }
                                    onOpen={() => onEnhancement( e.key )}/>
                            </li>
                        );
                    } ) }

                </ul>

            </section>

            <nav aria-label="リソースの種類" className="grid w-full grid-cols-[1fr_auto_1fr] items-center">
                { prev
                    ? <button type="button" onClick={() => setIndex( index - 1 )} className="cursor-pointer justify-self-start text-[clamp(.75rem,.83vw,1rem)] font-medium whitespace-nowrap text-white/55 outline-none hover:text-white focus-visible:text-white focus-visible:underline">{`< ${prev.label}`}</button>
                    : <span/> }
                <span aria-live="polite" className="text-[clamp(1.1rem,1.25vw,1.5rem)] leading-normal tracking-[.12em] whitespace-nowrap text-white">{current.label}</span>
                { next
                    ? <button type="button" onClick={() => setIndex( index + 1 )} className="cursor-pointer justify-self-end text-[clamp(.75rem,.83vw,1rem)] font-medium whitespace-nowrap text-white/55 outline-none hover:text-white focus-visible:text-white focus-visible:underline">{`${next.label} >`}</button>
                    : <span/> }
            </nav>

        </>
    );

}
