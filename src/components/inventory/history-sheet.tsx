"use client";

import { format } from "date-fns";
import { History } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ENHANCEMENT_BY_KEY, itemName, RECIPE_BY_KEY, stockKindOf } from "@/lib/inventory/catalog";
import type { InventoryEventRow } from "@/lib/inventory/data";
import type { ResolvedGrant } from "@/lib/inventory/loot";
import { grantLabel } from "./task-loot-card";

const KIND_LABEL: Record<InventoryEventRow[ "kind" ], string> = {
    loot: "タスク報酬",
    feed: "食事",
    use_enhancement: "強化アイテム",
    claim: "郵便箱",
    starter: "スターターパック",
    test: "テスト",
};

function describe( e: InventoryEventRow ): string {

    const p = e.payload as Record<string, unknown>;

    switch( e.kind ) {
        case "feed": {
            const kind = p.kind as "food" | "recipe" | "ingredient";
            const name = kind === "recipe" ? RECIPE_BY_KEY.get( String( p.key ) )?.name ?? String( p.key ) : itemName( kind, String( p.key ) );
            return `${name} ×${p.quantity ?? 1} を食べた`;
        }
        case "use_enhancement":
            return `${ENHANCEMENT_BY_KEY.get( String( p.key ) )?.name ?? p.key}: ${p.summary ?? ""}`;
        case "claim":
            return `受け取り: ${p.summary ?? ""}`;
        case "starter": {
            const granted = ( p.granted as { key: string; qty: number }[] | undefined ) ?? [];
            return granted.map( g => `${itemName( stockKindOf( g.key ) ?? "food", g.key )}×${g.qty}` ).join( "、" );
        }
        case "loot":
        case "test": {
            const grants = ( p.grants as ResolvedGrant[] | undefined ) ?? [];
            const text = grants.map( grantLabel ).join( "、" );
            // test events without items (inventory edits, clock) only show their note
            if( e.kind === "test" ) return text ? `${p.note ?? "テスト"}: ${text}` : String( p.note ?? "テスト" );
            return text || "なし";
        }
    }

}

/** Every inventory change, newest first. */
export function HistorySheet( { open, onOpenChange, history }: { open: boolean; onOpenChange: ( open: boolean ) => void; history: InventoryEventRow[] } ) {

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className="w-full sm:max-w-md">
                <SheetHeader>
                    <SheetTitle className="flex items-center gap-2"><History className="size-5"/> アイテム履歴</SheetTitle>
                    <SheetDescription>報酬・食事・強化アイテム・郵便箱の記録（新しい順、最新{history.length}件）</SheetDescription>
                </SheetHeader>
                <ol className="flex flex-col gap-2 overflow-y-auto px-4 pb-6">
                    { history.length === 0 && <li className="text-sm text-muted-foreground">まだ記録はありません。</li> }
                    { history.map( e => (
                        <li key={e.id} className="flex flex-col gap-0.5 rounded-lg border p-2.5 text-sm">
                            <span className="flex items-center justify-between text-xs text-muted-foreground">
                                <span className="font-semibold text-foreground">{KIND_LABEL[e.kind]}</span>
                                <span>{format( new Date( e.created_at ), "yyyy/MM/dd HH:mm" )}</span>
                            </span>
                            <span>{describe( e )}</span>
                            { e.xp > 0 && <span className="text-xs font-semibold text-emerald-700">+{e.xp} XP</span> }
                        </li>
                    ) ) }
                </ol>
            </SheetContent>
        </Sheet>
    );

}
