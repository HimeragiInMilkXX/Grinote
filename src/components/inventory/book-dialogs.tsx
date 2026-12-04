"use client";

import Image from "next/image";
import { ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
    DISCOVERIES, ENHANCEMENT_BY_KEY, FOOD_BY_KEY, INGREDIENT_BY_KEY, RARITY_LABEL, RECIPES, itemImage,
} from "@/lib/inventory/catalog";
import { cookableCount, recipeXp, type FeedRequest } from "@/lib/inventory/feeding";
import { PREFERENCE_LABEL, preferenceOf, quantityOf, type CharacterPreferences, type InventoryState } from "@/lib/inventory/state";
import { cn } from "@/lib/utils";

interface RecipeBookProps {
    open: boolean;
    onOpenChange: ( open: boolean ) => void;
    state: InventoryState;
    prefs: CharacterPreferences;
    busy: boolean;
    onFeed: ( req: FeedRequest ) => void;
    onCustom: ( req: Omit<FeedRequest, "quantity"> ) => void;
}

/** Unlocked recipes (with what they need and give) and the locked ones as hints. */
export function RecipeBookDialog( { open, onOpenChange, state, prefs, busy, onFeed, onCustom }: RecipeBookProps ) {

    const owned = state.recipes.length;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>レシピ帳（{owned} / {RECIPES.length}）</DialogTitle>
                    <DialogDescription>基本の食べ物と補助食材を組み合わせると、XPボーナスと特別な効果がつきます。レシピは今日の連続タスクや時間ボーナスで手に入ります。</DialogDescription>
                </DialogHeader>
                <div className="grid gap-2 sm:grid-cols-2">
                    { RECIPES.map( r => {
                        const unlocked = state.recipes.includes( r.key );
                        const food = FOOD_BY_KEY.get( r.food )!;
                        const ingredient = INGREDIENT_BY_KEY.get( r.ingredient )!;
                        const can = cookableCount( state, r );
                        const pref = preferenceOf( prefs, r.food );
                        return (
                            <div key={r.key} className={cn( "flex gap-3 rounded-xl border p-2.5", !unlocked && "bg-muted/50" )}>
                                <Image src={itemImage( "recipe", r.key )} alt="" width={56} height={56} className={unlocked ? "" : "grayscale opacity-50"}/>
                                <div className="flex min-w-0 grow flex-col gap-0.5 text-xs">
                                    <span className="text-sm font-semibold">{ unlocked ? r.name : "？？？" }</span>
                                    <span className="text-muted-foreground">
                                        {food.name}（{quantityOf( state, r.food )}）＋ { unlocked ? `${ingredient.name}（${quantityOf( state, r.ingredient )}）` : "？？？" }
                                    </span>
                                    { unlocked ? (
                                        <>
                                            <span>+{Math.round( r.bonus * 100 )}% ・ 満腹度なしで +{recipeXp( r, prefs )} XP（{PREFERENCE_LABEL[pref]}）</span>
                                            { r.special && <span className="text-orange-700">{r.description}</span> }
                                            <div className="mt-1 flex gap-1.5">
                                                <Button size="xs" disabled={can < 1 || busy} onClick={() => onFeed( { kind: "recipe", key: r.key, quantity: 1 } )}><ChefHat/> 作って与える</Button>
                                                <Button size="xs" variant="outline" disabled={can < 1 || busy} onClick={() => onCustom( { kind: "recipe", key: r.key } )}>個数を指定</Button>
                                                <span className="self-center text-muted-foreground">作れる数 {can}</span>
                                            </div>
                                        </>
                                    ) : <span className="text-muted-foreground">まだ覚えていないレシピ（ボーナス +{Math.round( r.bonus * 100 )}%）</span> }
                                </div>
                            </div>
                        );
                    } ) }
                </div>
            </DialogContent>
        </Dialog>
    );

}

/** Discoveries found so far and the enhancement each one unlocks. */
export function DiscoveriesDialog( { open, onOpenChange, state }: { open: boolean; onOpenChange: ( open: boolean ) => void; state: InventoryState } ) {

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>発見（{state.discoveries.length} / {DISCOVERIES.length}）</DialogTitle>
                    <DialogDescription>発見があると、対応する強化アイテムを使えるようになります。連続日数5日ごとに新しい発見が手に入ります。同じ発見が重なると、その強化アイテムになります。</DialogDescription>
                </DialogHeader>
                <div className="grid gap-2 sm:grid-cols-2">
                    { DISCOVERIES.map( d => {
                        const found = state.discoveries.includes( d.key );
                        const e = ENHANCEMENT_BY_KEY.get( d.enhancement )!;
                        return (
                            <div key={d.key} className={cn( "flex items-center gap-3 rounded-xl border p-2.5", !found && "bg-muted/50" )}>
                                <Image src={itemImage( "discovery", d.key )} alt="" width={52} height={52} className={found ? "" : "grayscale opacity-50"}/>
                                <div className="flex flex-col gap-0.5 text-xs">
                                    <span className="text-sm font-semibold">{ found ? d.name : "？？？" }</span>
                                    <span className="flex items-center gap-1">
                                        <Image src={itemImage( "enhancement", e.key )} alt="" width={18} height={18}/>
                                        {e.name}（{RARITY_LABEL[e.rarity]}）{ found ? "が使える" : "が使えるようになる" }
                                    </span>
                                    <span className="text-muted-foreground">所持 {quantityOf( state, e.key )} / {e.maxHold}</span>
                                </div>
                            </div>
                        );
                    } ) }
                </div>
            </DialogContent>
        </Dialog>
    );

}
