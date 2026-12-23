"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ENHANCEMENT_BY_KEY, FOOD_CATEGORIES, FOOD_CATEGORY_KEYS, RARITY_LABEL, itemImage, type FoodCategory } from "@/lib/inventory/catalog";
import { discoveryNameFor, enhancementBlock } from "@/lib/inventory/effects";
import { INVENTORY_ERROR_MESSAGES } from "@/lib/inventory/errors";
import { quantityOf, type InventoryState } from "@/lib/inventory/state";
import type { StreakStatus } from "@/lib/rewards/streaks";
import { cn } from "@/lib/utils";
import { PreviewCard, PreviewTitle } from "./dialog-parts";

interface EnhancementDialogProps {
    itemKey: string | null;
    state: InventoryState;
    streak: StreakStatus;
    restoreAmounts: Record<string, number>;
    busy: boolean;
    onClose: () => void;
    onUse: ( key: string, category?: FoodCategory ) => void;
}

/** Figma `EnhancementUse` / `EnhancementSpecial`: confirms using an enhancement and explains why it can't be used when blocked. */
export function EnhancementDialog( { itemKey, state, streak, restoreAmounts, busy, onClose, onUse }: EnhancementDialogProps ) {

    const [ shown, setShown ] = useState( itemKey );
    const [ category, setCategory ] = useState<FoodCategory | null>( null );
    useEffect( () => { if( itemKey ) { setShown( itemKey ); setCategory( null ); } }, [ itemKey ] );

    const key = itemKey ?? shown;
    const def = key ? ENHANCEMENT_BY_KEY.get( key ) : undefined;
    if( !def ) return null;

    const qty = quantityOf( state, def.key );
    const block = enhancementBlock( state, def.key, streak );
    const needsCategory = def.effect.kind === "reset_saturation_one";
    const canUse = !block && ( !needsCategory || !!category );

    return (
        <Dialog open={!!itemKey} onOpenChange={open => { if( !open ) onClose(); }}>
            <DialogContent className="sm:max-w-[520px]">

                <DialogHeader>
                    <DialogTitle>{ def.effect.kind === "streak_restore" ? "連続記録の修復" : needsCategory ? "満腹度をリセット" : "強化アイテムを使う" }</DialogTitle>
                    <div className="flex items-center gap-3 pt-1">
                        <Image src={itemImage( "enhancement", def.key )} alt="" width={56} height={56} className={cn( "size-14 shrink-0", block === "undiscovered" && "grayscale" )}/>
                        <div className="flex min-w-0 flex-col gap-1">
                            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                                {def.name}
                                <span className={cn( "rounded-full px-2 text-[11px] font-semibold", def.rarity === "rare" ? "bg-amber/20 text-amber" : "bg-white/10 text-white/70" )}>{RARITY_LABEL[def.rarity]}</span>
                            </p>
                            <DialogDescription className="text-[13px] text-white/85">{def.description}</DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <PreviewCard>
                    <p className="text-white/70">所持 {qty} / {def.maxHold} ・ 必要な発見：{discoveryNameFor( def )}</p>
                    { def.effect.kind === "streak_restore" && (
                        <>
                            <p>現在の連続 {streak.effective}日{ streak.lost > 0 ? ` ・ 途切れた連続 ${streak.lost}日` : "" }</p>
                            { restoreAmounts[def.key] > 0 && <PreviewTitle>→ 使うと +{restoreAmounts[def.key]}日（{streak.effective + restoreAmounts[def.key]}日に回復）</PreviewTitle> }
                        </>
                    ) }
                </PreviewCard>

                { needsCategory && !block && (
                    <div className="flex flex-col gap-2">
                        <span className="text-xs text-white/85">満腹度を0に戻すカテゴリを選んでください</span>
                        <div className="flex flex-wrap gap-2">
                            { FOOD_CATEGORY_KEYS.map( c => {
                                const value = state.saturation[c].value;
                                return (
                                    <button key={c} type="button" disabled={value <= 0 && state.saturation[c].progress <= 0}
                                        onClick={() => setCategory( c )} aria-pressed={category === c}
                                        className={cn( "cursor-pointer rounded-md px-3 py-2 text-xs font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-teal disabled:cursor-not-allowed disabled:opacity-40", category === c ? "bg-teal" : "bg-selected hover:bg-selected/70" )}>
                                        {FOOD_CATEGORIES[c].icon} {FOOD_CATEGORIES[c].name}（{value}）
                                    </button>
                                );
                            } ) }
                        </div>
                    </div>
                )}

                { block && block !== "not_enough" && (
                    <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber/70 bg-selected px-3 py-2.5 text-xs text-white/85">
                        <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amber"/>
                        <span>{INVENTORY_ERROR_MESSAGES[block]}</span>
                    </div>
                )}

                <DialogFooter className="gap-2.5">
                    <Button size="modal" variant="secondary" onClick={onClose} disabled={busy}>キャンセル</Button>
                    <Button size="modal" onClick={() => canUse && onUse( def.key, category ?? undefined )} disabled={!canUse || busy || qty < 1}>使う</Button>
                </DialogFooter>

            </DialogContent>
        </Dialog>
    );

}
