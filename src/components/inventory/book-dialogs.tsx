"use client";

import Image from "next/image";
import { ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
    DISCOVERIES, ENHANCEMENT_BY_KEY, FOOD_BY_KEY, INGREDIENT_BY_KEY, RARITY_LABEL, RECIPES, itemImage,
} from "@/lib/inventory/catalog";
import { cookableCount, recipeXp, type FeedRequest } from "@/lib/inventory/feeding";
import { PREFERENCE_LABEL, preferenceOf, quantityOf, type CharacterPreferences, type InventoryState } from "@/lib/inventory/state";
import { cn } from "@/lib/utils";
import { DialogClose } from "@/components/ui/dialog";

interface RecipeBookProps {
    open: boolean;
    onOpenChange: ( open: boolean ) => void;
    state: InventoryState;
    prefs: CharacterPreferences;
    busy: boolean;
    onFeed: ( req: FeedRequest ) => void;
    onCustom: ( req: Omit<FeedRequest, "quantity"> ) => void;
}

/** Figma `RecipeAndDiscoveryBook` (レシピ帳): unlocked recipes (with what they need and give) and the locked ones as `？？？`. */
export function RecipeBookDialog( { open, onOpenChange, state, prefs, busy, onFeed, onCustom }: RecipeBookProps ) {

    const owned = state.recipes.length;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-[640px]">
                <DialogHeader>
                    <DialogTitle>レシピ帳（{owned} / {RECIPES.length}）</DialogTitle>
                    <DialogDescription className="text-[13px] text-white/85">
                        基本の食べ物と補助食材を組み合わせると、XPボーナスと特別な効果がつきます。<br/>レシピは今日の連続タスクや時間ボーナスで手に入ります。
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-2.5 sm:grid-cols-2">
                    { RECIPES.map( r => {
                        const unlocked = state.recipes.includes( r.key );
                        const food = FOOD_BY_KEY.get( r.food )!;
                        const ingredient = INGREDIENT_BY_KEY.get( r.ingredient )!;
                        const can = cookableCount( state, r );
                        const pref = preferenceOf( prefs, r.food );
                        return (
                            <div key={r.key} className={cn( "flex gap-3 rounded-lg px-2.5 py-3", unlocked ? "bg-panel" : "bg-selected" )}>
                                <Image src={itemImage( "recipe", r.key )} alt="" width={56} height={56} className={cn( "size-14 shrink-0", !unlocked && "grayscale opacity-50" )}/>
                                <div className="flex min-w-0 grow flex-col gap-1 text-[11px]">
                                    <span className={cn( "text-[13px] font-semibold", unlocked ? "text-white" : "text-white/45" )}>{ unlocked ? r.name : "？？？" }</span>
                                    <span className={unlocked ? "text-white/70" : "text-white/40"}>
                                        {food.name}（{quantityOf( state, r.food )}）＋ { unlocked ? `${ingredient.name}（${quantityOf( state, r.ingredient )}）` : "？？？" }
                                    </span>
                                    { unlocked ? (
                                        <>
                                            <span className="text-white/85">作れる数 {can} ・ +{Math.round( r.bonus * 100 )}% ・ 満腹度なしで +{recipeXp( r, prefs )} XP（{PREFERENCE_LABEL[pref]}）</span>
                                            { r.special && <span className="text-amber">{r.description}</span> }
                                            <div className="mt-1 flex flex-wrap gap-1.5">
                                                <Button size="xs" disabled={can < 1 || busy} onClick={() => onFeed( { kind: "recipe", key: r.key, quantity: 1 } )}><ChefHat/> 作って与える</Button>
                                                <Button size="xs" variant="secondary" disabled={can < 1 || busy} onClick={() => onCustom( { kind: "recipe", key: r.key } )}>個数を指定</Button>
                                            </div>
                                        </>
                                    ) : <span className="text-white/40">未解放（ボーナス +{Math.round( r.bonus * 100 )}%）</span> }
                                </div>
                            </div>
                        );
                    } ) }
                </div>
                <DialogFooter>
                    <DialogClose render={<Button size="modal" variant="secondary"/>}>閉じる</DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}

/** Figma `DiscoveriesBook`: discoveries found so far and the enhancement each one unlocks. */
export function DiscoveriesDialog( { open, onOpenChange, state }: { open: boolean; onOpenChange: ( open: boolean ) => void; state: InventoryState } ) {

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-[580px]">
                <DialogHeader>
                    <DialogTitle>発見（{state.discoveries.length} / {DISCOVERIES.length}）</DialogTitle>
                    <DialogDescription className="text-xs text-white/85">
                        発見があると、対応する強化アイテムを使えるようになります。<br/>連続日数5日ごとに新しい発見が手に入ります。同じ発見が重なると、その強化アイテムになります。
                    </DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    { DISCOVERIES.map( d => {
                        const found = state.discoveries.includes( d.key );
                        const e = ENHANCEMENT_BY_KEY.get( d.enhancement )!;
                        return (
                            <div key={d.key} className={cn( "flex flex-col gap-1 rounded-lg p-2.5", found ? "bg-panel" : "bg-selected" )}>
                                <Image src={itemImage( "discovery", d.key )} alt="" width={40} height={40} className={cn( "mb-1 size-10", !found && "grayscale opacity-50" )}/>
                                <span className={cn( "text-xs font-semibold", found ? "text-white" : "text-white/45" )}>{ found ? d.name : "？？？" }</span>
                                { found
                                    ? <span className="text-[10px] text-teal">{e.name}（{RARITY_LABEL[e.rarity]}） ・ 所持 {quantityOf( state, e.key )} / {e.maxHold}</span>
                                    : <span className="text-[10px] text-white/40">未発見</span> }
                            </div>
                        );
                    } ) }
                </div>
                <DialogFooter>
                    <DialogClose render={<Button size="modal" variant="secondary"/>}>閉じる</DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}
