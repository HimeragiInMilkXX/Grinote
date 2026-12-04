"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ENHANCEMENT_BY_KEY, FOOD_CATEGORIES, FOOD_CATEGORY_KEYS, RARITY_LABEL, itemImage, type FoodCategory } from "@/lib/inventory/catalog";
import { discoveryNameFor, enhancementBlock } from "@/lib/inventory/effects";
import { INVENTORY_ERROR_MESSAGES } from "@/lib/inventory/errors";
import { quantityOf, type InventoryState } from "@/lib/inventory/state";
import type { StreakStatus } from "@/lib/rewards/streaks";
import { cn } from "@/lib/utils";

interface EnhancementDialogProps {
    itemKey: string | null;
    state: InventoryState;
    streak: StreakStatus;
    restoreAmounts: Record<string, number>;
    busy: boolean;
    onClose: () => void;
    onUse: ( key: string, category?: FoodCategory ) => void;
}

/** Confirms using an enhancement and explains why it can't be used when blocked. */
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
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <div className="flex items-center gap-3">
                        <Image src={itemImage( "enhancement", def.key )} alt="" width={72} height={72} className={block === "undiscovered" ? "grayscale" : ""}/>
                        <div className="flex flex-col gap-1">
                            <DialogTitle className="flex items-center gap-2">
                                {def.name}
                                <span className={cn( "rounded-full px-2 text-xs font-semibold", def.rarity === "rare" ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-800" )}>{RARITY_LABEL[def.rarity]}</span>
                            </DialogTitle>
                            <DialogDescription>{def.description}</DialogDescription>
                            <span className="text-xs text-muted-foreground">所持 {qty} / {def.maxHold} ・ 必要な発見: {discoveryNameFor( def )}</span>
                        </div>
                    </div>
                </DialogHeader>

                { def.effect.kind === "streak_restore" && (
                    <p className="text-sm">
                        現在の連続 <b>{streak.effective}日</b>
                        { streak.lost > 0 ? `・途切れた連続 ${streak.lost}日` : "" }
                        { restoreAmounts[def.key] > 0 && <> → 使うと <b>+{restoreAmounts[def.key]}日</b>（{streak.effective + restoreAmounts[def.key]}日に）</> }
                    </p>
                )}

                { needsCategory && !block && (
                    <div className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium">満腹度を0に戻すカテゴリ</span>
                        <div className="grid grid-cols-4 gap-1.5">
                            { FOOD_CATEGORY_KEYS.map( c => {
                                const value = state.saturation[c].value;
                                return (
                                    <button key={c} type="button" disabled={value <= 0 && state.saturation[c].progress <= 0}
                                        onClick={() => setCategory( c )}
                                        className={cn( "rounded-lg border px-2 py-1.5 text-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-40", category === c && "border-primary bg-primary/10" )}>
                                        {FOOD_CATEGORIES[c].icon} {FOOD_CATEGORIES[c].name}<br/><span className="tabular-nums">{value}</span>
                                    </button>
                                );
                            } ) }
                        </div>
                    </div>
                )}

                { block && block !== "not_enough" && (
                    <Alert>
                        <Lock/>
                        <AlertDescription>{INVENTORY_ERROR_MESSAGES[block]}</AlertDescription>
                    </Alert>
                )}

                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={busy}>キャンセル</Button>
                    <Button onClick={() => canUse && onUse( def.key, category ?? undefined )} disabled={!canUse || busy || qty < 1}>使う</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}
