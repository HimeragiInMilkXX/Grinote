"use client";

import { format, isToday, isYesterday } from "date-fns";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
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

/** 今日 21:40 / 昨日 19:02 / 12/3 08:15 */
function when( iso: string ): string {

    const date = new Date( iso );
    if( isToday( date ) ) return `今日 ${format( date, "HH:mm" )}`;
    if( isYesterday( date ) ) return `昨日 ${format( date, "HH:mm" )}`;
    return format( date, "M/d HH:mm" );

}

/** Figma `Sheet / Inventory / History`: every inventory change, newest first. */
export function HistorySheet( { open, onOpenChange, history }: { open: boolean; onOpenChange: ( open: boolean ) => void; history: InventoryEventRow[] } ) {

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className="w-full gap-3.5 px-5 py-6 sm:max-w-[440px]">
                <SheetHeader className="p-0 pr-9">
                    <SheetTitle className="text-base font-semibold">インベントリ履歴</SheetTitle>
                </SheetHeader>
                <ol className="flex flex-col gap-2.5 overflow-y-auto">
                    { history.length === 0 && <li className="text-xs text-white/60">まだ記録はありません。</li> }
                    { history.map( e => (
                        <li key={e.id} className="flex items-center justify-between gap-3 rounded-lg bg-selected px-3.5 py-3">
                            <span className="flex min-w-0 flex-col gap-1">
                                <span className="text-[13px] font-semibold break-words text-white">{KIND_LABEL[e.kind]}：{describe( e )}</span>
                                <span className="text-[11px] text-white/55">{when( e.created_at )}</span>
                            </span>
                            { e.xp > 0 && <span className="shrink-0 text-sm font-bold text-teal">+{e.xp} XP</span> }
                        </li>
                    ) ) }
                </ol>
            </SheetContent>
        </Sheet>
    );

}
