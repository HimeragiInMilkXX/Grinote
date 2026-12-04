"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Inbox } from "lucide-react";
import { toast } from "sonner";
import { useSetAtom } from "jotai";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
            <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Inbox className="size-5"/> {title}（{items.length}）</DialogTitle>
                    <DialogDescription>{ description ?? "選んで受け取る報酬です。閉じても、受け取るまでここに残ります。" }</DialogDescription>
                </DialogHeader>

                { items.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">受け取っていない報酬はありません。</p>
                ) : (
                    <div className="flex flex-col gap-3">
                        <div className="flex flex-wrap gap-1.5">
                            { items.map( item => (
                                <button key={item.id} type="button" onClick={() => setActiveId( item.id )}
                                    className={cn( "rounded-lg border px-2.5 py-1.5 text-left text-xs cursor-pointer", item.id === activeId ? "border-primary bg-primary/10" : "hover:bg-muted" )}>
                                    <span className="block font-semibold">{mailboxTitle( item )}</span>
                                    <span className="text-muted-foreground">{MAILBOX_REASON_LABEL[item.payload.reason] ?? ""}{ item.payload.item ? `（${itemName( "enhancement", item.payload.item )}）` : "" } ・ {format( new Date( item.created_at ), "M/d HH:mm" )}</span>
                                </button>
                            ) ) }
                        </div>
                        { active && <ClaimPanel key={active.id} item={active} state={state} prefs={prefs} busy={busy} onClaim={c => claim( active, c )}/> }
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );

}

function ClaimPanel( { item, state, prefs, busy, onClaim }: { item: MailboxItem; state: InventoryState; prefs: CharacterPreferences; busy: boolean; onClaim: ( c: MailboxClaim ) => void } ) {

    const options = claimOptions( item, state );
    const [ counts, setCounts ] = useState<Record<string, number>>( {} );
    const [ choice, setChoice ] = useState<{ type: "recipe" | "discovery"; key: string } | null>( null );

    if( options.mode === "foods" ) {

        const picked = Object.values( counts ).reduce( ( s, n ) => s + n, 0 );
        const left = options.count - picked;
        const keys = Object.entries( counts ).flatMap( ( [ k, n ] ) => Array( n ).fill( k ) as string[] );

        return (
            <div className="flex flex-col gap-2 rounded-xl border p-3">
                { item.kind === "pick_recipe_or_discovery" && <span className="text-xs text-orange-700">レシピと発見はすべて持っているので、代わりに好きな食べ物を{options.count}つ選べます。</span> }
                <span className="text-sm font-semibold">好きな食べ物を{options.count}つ選んでください（あと{left}）</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    { FOODS.map( f => {
                        const n = counts[f.key] ?? 0;
                        const pref = preferenceOf( prefs, f.key );
                        return (
                            <div key={f.key} className={cn( "flex flex-col items-center gap-1 rounded-lg border p-2 text-xs", n > 0 && "border-primary bg-primary/5" )}>
                                <Image src={itemImage( "food", f.key )} alt="" width={40} height={40}/>
                                <span className="font-medium">{f.name}</span>
                                <span className="text-muted-foreground">{PREFERENCE_LABEL[pref]}</span>
                                <div className="flex items-center gap-1">
                                    <Button size="icon-xs" variant="outline" disabled={n < 1} onClick={() => setCounts( c => ( { ...c, [f.key]: n - 1 } ) )}>−</Button>
                                    <span className="w-4 text-center tabular-nums">{n}</span>
                                    <Button size="icon-xs" variant="outline" disabled={left < 1} onClick={() => setCounts( c => ( { ...c, [f.key]: n + 1 } ) )}>＋</Button>
                                </div>
                            </div>
                        );
                    } ) }
                </div>
                <Button disabled={left !== 0 || busy} onClick={() => onClaim( { type: "foods", keys } )}>{ busy ? <><Spinner/> 受け取り中…</> : "受け取る" }</Button>
            </div>
        );

    }

    const Choice = ( { type, k }: { type: "recipe" | "discovery"; k: string } ) => {
        const selected = choice?.type === type && choice.key === k;
        const sub = type === "recipe"
            ? `+${Math.round( RECIPE_BY_KEY.get( k )!.bonus * 100 )}%`
            : `${ENHANCEMENT_BY_KEY.get( DISCOVERY_BY_KEY.get( k )!.enhancement )!.name}が使える`;
        return (
            <button type="button" onClick={() => setChoice( { type, key: k } )}
                className={cn( "flex items-center gap-2 rounded-lg border p-2 text-left text-xs cursor-pointer", selected ? "border-primary bg-primary/10" : "hover:bg-muted" )}>
                <Image src={itemImage( type, k )} alt="" width={36} height={36}/>
                <span className="flex flex-col"><span className="font-medium">{itemName( type, k )}</span><span className="text-muted-foreground">{sub}</span></span>
            </button>
        );
    };

    return (
        <div className="flex flex-col gap-2 rounded-xl border p-3">
            <span className="text-sm font-semibold">まだ持っていないレシピか発見を1つ選んでください</span>
            { options.recipes.length > 0 && <>
                <span className="text-xs text-muted-foreground">レシピ</span>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">{ options.recipes.map( k => <Choice key={k} type="recipe" k={k}/> ) }</div>
            </> }
            { options.discoveries.length > 0 && <>
                <span className="text-xs text-muted-foreground">発見</span>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">{ options.discoveries.map( k => <Choice key={k} type="discovery" k={k}/> ) }</div>
            </> }
            <Button disabled={!choice || busy} onClick={() => choice && onClaim( choice )}>{ busy ? <><Spinner/> 受け取り中…</> : "受け取る" }</Button>
        </div>
    );

}
