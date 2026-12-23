"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useSetAtom } from "jotai";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StepperButton } from "./dialog-parts";
import { inventoryVersionAtom } from "@/atoms/inventory_atoms";
import { claimMailboxItem } from "@/lib/inventory/actions";
import type { InventoryView } from "@/lib/inventory/data";
import { DISCOVERY_BY_KEY, ENHANCEMENT_BY_KEY, FOODS, RECIPE_BY_KEY, itemImage, itemName } from "@/lib/inventory/catalog";
import { claimOptions, MAILBOX_REASON_LABEL, mailboxTitle, type MailboxClaim, type MailboxItem } from "@/lib/inventory/mailbox";
import { PREFERENCE_LABEL, preferenceOf, type CharacterPreferences, type InventoryState } from "@/lib/inventory/state";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface MailboxDialogProps {
    projectId: string;
    open: boolean;
    onOpenChange: ( open: boolean ) => void;
    items: MailboxItem[];
    state: InventoryState;
    prefs: CharacterPreferences;
    /** Called with the new view after each claim. */
    onClaimed: ( view: InventoryView ) => void;
    title?: string;
    description?: string;
}

/** The reward mailbox: rewards that need a choice. Closing keeps the rest for later. */
export function MailboxDialog( { projectId, open, onOpenChange, items, state, prefs, onClaimed, title = "郵便箱", description }: MailboxDialogProps ) {

    const [ activeId, setActiveId ] = useState<number | null>( items[0]?.id ?? null );
    const [ busy, setBusy ] = useState( false );
    const bumpVersion = useSetAtom( inventoryVersionAtom );

    useEffect( () => {
        if( !items.some( i => i.id === activeId ) ) setActiveId( items[0]?.id ?? null );
    }, [ items, activeId ] );

    const active = items.find( i => i.id === activeId ) ?? null;

    async function claim( item: MailboxItem, claim: MailboxClaim ) {

        setBusy( true );
        const res = await claimMailboxItem( projectId, item.id, claim );
        setBusy( false );

        if( res.view ) onClaimed( res.view );
        bumpVersion( v => v + 1 );

        if( !res.ok ) { toast.error( res.message ); return; }
        toast.success( `受け取りました: ${res.summary}` );

    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-[640px]">
                <DialogHeader>
                    <DialogTitle>{title}（{items.length}）</DialogTitle>
                    <DialogDescription className="text-[13px] text-white/85">{ description ?? <>選んで受け取る報酬です。<br/>閉じても、受け取るまでここに残ります。</> }</DialogDescription>
                </DialogHeader>

                { items.length === 0 ? (
                    <>
                        <p className="py-2 text-xs text-white/85">受け取っていない報酬はありません。</p>
                        <DialogFooter><DialogClose render={<Button size="modal" variant="secondary"/>}>閉じる</DialogClose></DialogFooter>
                    </>
                ) : (
                    <div className="flex flex-col gap-3">
                        { items.length > 1 && (
                            <div className="flex flex-wrap gap-2">
                                { items.map( item => (
                                    <button key={item.id} type="button" onClick={() => setActiveId( item.id )} aria-pressed={item.id === activeId}
                                        className={cn( "cursor-pointer rounded-lg border px-3 py-2 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-teal", item.id === activeId ? "border-teal bg-panel" : "border-line bg-selected hover:bg-selected/70" )}>
                                        <span className="block text-[13px] font-semibold text-white">{mailboxTitle( item )}</span>
                                        <span className="text-[11px] text-white/60">{MAILBOX_REASON_LABEL[item.payload.reason] ?? ""}{ item.payload.item ? `（${itemName( "enhancement", item.payload.item )}）` : "" } ・ {format( new Date( item.created_at ), "M/d HH:mm" )}</span>
                                    </button>
                                ) ) }
                            </div>
                        ) }
                        { active && <ClaimPanel key={active.id} item={active} state={state} prefs={prefs} busy={busy} onClaim={c => claim( active, c )} onLater={() => onOpenChange( false )}/> }
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );

}

/** Figma `Row / MailboxItemStepper` and `MailboxPickReward`: the choice of one mailbox item and the あとで / 受け取る buttons. */
function ClaimPanel( { item, state, prefs, busy, onClaim, onLater }: { item: MailboxItem; state: InventoryState; prefs: CharacterPreferences; busy: boolean; onClaim: ( c: MailboxClaim ) => void; onLater: () => void } ) {

    const options = claimOptions( item, state );
    const [ counts, setCounts ] = useState<Record<string, number>>( {} );
    const [ choice, setChoice ] = useState<{ type: "recipe" | "discovery"; key: string } | null>( null );

    if( options.mode === "foods" ) {

        const picked = Object.values( counts ).reduce( ( s, n ) => s + n, 0 );
        const left = options.count - picked;
        const keys = Object.entries( counts ).flatMap( ( [ k, n ] ) => Array( n ).fill( k ) as string[] );

        return (
            <div className="flex flex-col gap-3">
                { item.kind === "pick_recipe_or_discovery" && <p className="text-xs text-amber">レシピと発見はすべて持っているので、代わりに好きな食べ物を{options.count}つ選べます。</p> }
                <p className="text-[13px] text-white/85">好きな食べ物を{options.count}つ選んでください（あと{left}）</p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    { FOODS.map( f => {
                        const n = counts[f.key] ?? 0;
                        const pref = preferenceOf( prefs, f.key );
                        return (
                            <div key={f.key} className={cn( "flex flex-col items-center justify-center gap-2 rounded-lg bg-panel p-3", n > 0 && "ring-1 ring-teal" )}>
                                <Image src={itemImage( "food", f.key )} alt="" width={40} height={40}/>
                                <span className="text-[13px] font-semibold whitespace-nowrap text-white">{f.name}</span>
                                <span className="text-[11px] text-white/60">{PREFERENCE_LABEL[pref]}</span>
                                <div className="flex items-center gap-4">
                                    <StepperButton label={`${f.name}を1つ減らす`} disabled={n < 1} onClick={() => setCounts( c => ( { ...c, [f.key]: n - 1 } ) )}>−</StepperButton>
                                    <span className="w-3 text-center text-sm font-semibold text-teal tabular-nums">{n}</span>
                                    <StepperButton label={`${f.name}を1つ増やす`} disabled={left < 1} onClick={() => setCounts( c => ( { ...c, [f.key]: n + 1 } ) )}>＋</StepperButton>
                                </div>
                            </div>
                        );
                    } ) }
                </div>
                <div className="flex items-center justify-end gap-2.5">
                    <Button size="modal" variant="secondary" onClick={onLater}>あとで</Button>
                    <Button size="modal" disabled={left !== 0 || busy} onClick={() => onClaim( { type: "foods", keys } )}>{ busy ? <><Spinner/> 受け取り中…</> : `受け取る（${picked}/${options.count}）` }</Button>
                </div>
            </div>
        );

    }

    const Choice = ( { type, k }: { type: "recipe" | "discovery"; k: string } ) => {
        const selected = choice?.type === type && choice.key === k;
        const sub = type === "recipe"
            ? `+${Math.round( RECIPE_BY_KEY.get( k )!.bonus * 100 )}%`
            : `${ENHANCEMENT_BY_KEY.get( DISCOVERY_BY_KEY.get( k )!.enhancement )!.name}が使える`;
        return (
            <button type="button" onClick={() => setChoice( { type, key: k } )} aria-pressed={selected}
                className={cn( "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-teal", selected ? "border-teal bg-panel" : "border-line bg-selected hover:bg-selected/70" )}>
                <Image src={itemImage( type, k )} alt="" width={32} height={32} className="shrink-0"/>
                <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[10px] font-semibold text-teal">{type === "recipe" ? "レシピ" : "発見"}</span>
                    <span className="text-[13px] font-semibold text-white">{itemName( type, k )}</span>
                    <span className="text-[11px] text-white/60">{sub}</span>
                </span>
            </button>
        );
    };

    return (
        <div className="flex flex-col gap-3">
            <p className="text-xs text-white/85">まだ持っていないレシピか発見を1つ選んでください</p>
            { options.recipes.length > 0 && <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">{ options.recipes.map( k => <Choice key={k} type="recipe" k={k}/> ) }</div> }
            { options.discoveries.length > 0 && <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">{ options.discoveries.map( k => <Choice key={k} type="discovery" k={k}/> ) }</div> }
            <div className="flex items-center justify-end gap-2.5">
                <Button size="modal" variant="secondary" onClick={onLater}>あとで</Button>
                <Button size="modal" disabled={!choice || busy} onClick={() => choice && onClaim( choice )}>{ busy ? <><Spinner/> 受け取り中…</> : "受け取る" }</Button>
            </div>
        </div>
    );

}
