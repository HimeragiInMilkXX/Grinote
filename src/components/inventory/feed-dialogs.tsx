"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { AlertTriangle, ChefHat, Sparkles } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
    FOOD_BY_KEY, FOOD_CATEGORIES, INGREDIENT_BY_KEY, RECIPE_BY_KEY, itemImage, recipesUsing, type RecipeDef,
} from "@/lib/inventory/catalog";
import { applyFeed, cookableCount, MAX_FEED_QUANTITY, previewNextUnit, recipeXp, recommendedRecipe, type FeedRequest } from "@/lib/inventory/feeding";
import { PREFERENCE_LABEL, preferenceOf, quantityOf, type CharacterPreferences, type InventoryState } from "@/lib/inventory/state";
import { INVENTORY_CONFIG } from "@/lib/inventory/config";
import { PREFERENCE_BADGE } from "./item-tile";
import { cn } from "@/lib/utils";

export type FeedTarget = { kind: "food" | "ingredient"; key: string };

interface FeedDialogProps {
    target: FeedTarget | null;
    state: InventoryState;
    prefs: CharacterPreferences;
    busy: boolean;
    onClose: () => void;
    onFeed: ( req: FeedRequest ) => void;
    /** Opens the custom quantity dialog for a request. */
    onCustom: ( req: Omit<FeedRequest, "quantity"> ) => void;
}

/** Popup of a food or an ingredient: attributes, preference, saturation, recipe advice, feed buttons. */
export function FeedDialog( { target, state, prefs, busy, onClose, onFeed, onCustom }: FeedDialogProps ) {

    // keep the last target while the close animation runs
    const [ shown, setShown ] = useState( target );
    useEffect( () => { if( target ) setShown( target ); }, [ target ] );

    const t = target ?? shown;
    if( !t ) return null;

    const isFood = t.kind === "food";
    const food = isFood ? FOOD_BY_KEY.get( t.key ) : undefined;
    const ingredient = !isFood ? INGREDIENT_BY_KEY.get( t.key ) : undefined;
    const item = food ?? ingredient;
    if( !item ) return null;

    const qty = quantityOf( state, t.key );
    const unit = previewNextUnit( state, { kind: t.kind, key: t.key }, prefs );
    const preference = food ? preferenceOf( prefs, food.key ) : null;
    const saturation = food ? state.saturation[food.category] : null;
    const recommended = recommendedRecipe( state, t.key, prefs );
    const recipes = recipesUsing( t.key );

    return (
        <Dialog open={!!target} onOpenChange={open => { if( !open ) onClose(); }}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <div className="flex items-center gap-3">
                        <Image src={itemImage( t.kind, t.key )} alt="" width={72} height={72}/>
                        <div className="flex flex-col gap-1">
                            <DialogTitle className="flex items-center gap-2">
                                {item.name}
                                { preference && <span className={cn( "rounded-full px-2 text-xs font-semibold", PREFERENCE_BADGE[preference].className )}>{PREFERENCE_LABEL[preference]}</span> }
                            </DialogTitle>
                            <DialogDescription>{item.description}</DialogDescription>
                            <span className="text-xs text-muted-foreground">所持 {qty} 個{ food ? ` ・ カテゴリ: ${FOOD_CATEGORIES[food.category].icon} ${FOOD_CATEGORIES[food.category].name}` : " ・ 補助食材" }</span>
                        </div>
                    </div>
                </DialogHeader>

                <div className="grid grid-cols-2 gap-2 text-sm">
                    <Stat label="次の1個のXP" value={unit ? `+${unit.xp} XP` : "-"}/>
                    { food && saturation
                        ? <Stat label="満腹度 / 効率" value={`${saturation.value} / ${100 - saturation.value}%`}/>
                        : <Stat label="満腹度" value="影響なし"/> }
                    { food && preference && (
                        <Stat label="好み" value={`${PREFERENCE_LABEL[preference]}（×${INVENTORY_CONFIG.preferenceMultiplier[preference].toFixed( 2 )}）`}/>
                    )}
                    { unit?.effectUsed && <Stat label="発動中の効果" value={`${PREFERENCE_LABEL[unit.preference!]}として食べる`}/> }
                </div>

                { !isFood && (
                    <Alert className="border-amber-300 bg-amber-50 text-amber-900">
                        <AlertTriangle/>
                        <AlertTitle>そのまま食べるのはもったいない！</AlertTitle>
                        <AlertDescription className="text-amber-900">
                            補助食材だけだと +{INVENTORY_CONFIG.ingredientXp} XP しかもらえません。レシピで基本の食べ物と組み合わせると、
                            XPが大きく増えて特別な効果もつきます。レシピを手に入れるまで取っておくのがおすすめです。
                        </AlertDescription>
                    </Alert>
                )}

                { recommended ? (
                    <RecipeSuggestion recipe={recommended} state={state} prefs={prefs} busy={busy}
                        onCook={() => onFeed( { kind: "recipe", key: recommended.key, quantity: 1 } )}
                        onCustom={() => onCustom( { kind: "recipe", key: recommended.key } )}/>
                ) : recipes.length > 0 && (
                    <div className="flex flex-col gap-1.5 rounded-lg border p-2.5 text-xs">
                        <span className="font-semibold">この食材を使うレシピ</span>
                        { recipes.map( r => {
                            const owned = state.recipes.includes( r.key );
                            const partner = r.food === t.key ? INGREDIENT_BY_KEY.get( r.ingredient )!.name : FOOD_BY_KEY.get( r.food )!.name;
                            return (
                                <span key={r.key} className="flex items-center gap-2">
                                    <Image src={itemImage( "recipe", r.key )} alt="" width={24} height={24} className={owned ? "" : "grayscale opacity-60"}/>
                                    { owned ? r.name : "？？？（未収得のレシピ）" }
                                    <span className="text-muted-foreground">＋{partner}</span>
                                    { owned && <span className="ml-auto text-muted-foreground">材料が足りません</span> }
                                </span>
                            );
                        } ) }
                    </div>
                )}

                <DialogFooter className="gap-2">

                    { busy && <Spinner className="self-center" aria-label="処理中"/> }
                    <Button variant="outline" onClick={onClose} disabled={busy}>キャンセル</Button>
                    <Button variant="secondary" onClick={() => onCustom( { kind: t.kind, key: t.key } )} disabled={busy || qty < 1}>個数を指定</Button>
                    <Button onClick={() => onFeed( { kind: t.kind, key: t.key, quantity: 1 } )} disabled={busy || qty < 1}>1個あげる</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}

function Stat( { label, value }: { label: string; value: string } ) {

    return (
        <div className="flex flex-col rounded-lg bg-muted/60 px-2.5 py-1.5">
            <span className="text-[11px] text-muted-foreground">{label}</span>
            <span className="font-semibold">{value}</span>
        </div>
    );

}

function RecipeSuggestion( { recipe, state, prefs, busy, onCook, onCustom }: { recipe: RecipeDef; state: InventoryState; prefs: CharacterPreferences; busy: boolean; onCook: () => void; onCustom: () => void } ) {

    const unit = previewNextUnit( state, { kind: "recipe", key: recipe.key }, prefs );

    return (
        <div className="flex flex-col gap-2 rounded-lg border-2 border-orange-300 bg-orange-50 p-3">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-orange-800"><Sparkles className="size-4"/> おすすめ: レシピで食べさせよう</span>
            <div className="flex items-center gap-3">
                <Image src={itemImage( "recipe", recipe.key )} alt="" width={48} height={48}/>
                <div className="flex flex-col text-sm">
                    <span className="font-semibold">{recipe.name}</span>
                    <span className="text-xs text-muted-foreground">
                        {FOOD_BY_KEY.get( recipe.food )!.name} ＋ {INGREDIENT_BY_KEY.get( recipe.ingredient )!.name} ・ ボーナス +{Math.round( recipe.bonus * 100 )}%
                    </span>
                    <span className="text-xs">次の1皿: <b>+{unit?.xp ?? recipeXp( recipe, prefs )} XP</b>（作れる数 {cookableCount( state, recipe )}）</span>
                </div>
            </div>
            <div className="flex gap-2">
                <Button size="sm" className="grow cursor-pointer" onClick={onCook} disabled={busy}><ChefHat/> レシピで与える</Button>
                <Button size="sm" variant="outline" onClick={onCustom} disabled={busy}>個数を指定</Button>
            </div>
        </div>
    );

}

interface QuantityDialogProps {
    request: Omit<FeedRequest, "quantity"> | null;
    state: InventoryState;
    prefs: CharacterPreferences;
    busy: boolean;
    onClose: () => void;
    onFeed: ( req: FeedRequest ) => void;
}

/** Number input for "個数を指定", with a live XP preview that includes saturation. */
export function QuantityDialog( { request, state, prefs, busy, onClose, onFeed }: QuantityDialogProps ) {

    const [ value, setValue ] = useState( "1" );
    const [ shown, setShown ] = useState( request );
    useEffect( () => { if( request ) { setShown( request ); setValue( "1" ); } }, [ request ] );

    const r = request ?? shown;
    if( !r ) return null;

    const recipe = r.kind === "recipe" ? RECIPE_BY_KEY.get( r.key ) : undefined;
    const max = Math.min( MAX_FEED_QUANTITY, recipe ? cookableCount( state, recipe ) : quantityOf( state, r.key ) );
    const name = recipe?.name ?? FOOD_BY_KEY.get( r.key )?.name ?? INGREDIENT_BY_KEY.get( r.key )?.name ?? r.key;

    const n = Math.floor( Number( value ) );
    const valid = Number.isInteger( n ) && n >= 1 && n <= max;

    let preview: { total: number; last: number } | null = null;
    if( valid ) {
        try {
            const res = applyFeed( state, { ...r, quantity: n }, prefs );
            preview = { total: res.totalXp, last: res.units.at( -1 )!.xp };
        } catch { preview = null; }
    }

    return (
        <Dialog open={!!request} onOpenChange={open => { if( !open ) onClose(); }}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{name}をいくつあげる？</DialogTitle>
                    <DialogDescription>{ max > 0 ? `1〜${max}個まで選べます。` : "足りないため、あげられません。" }</DialogDescription>
                </DialogHeader>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setValue( String( Math.max( 1, ( n || 1 ) - 1 ) ) )}>−</Button>
                    <Input type="number" min={1} max={max} value={value} onChange={e => setValue( e.target.value )} className="text-center" aria-label="個数"/>
                    <Button variant="outline" size="sm" onClick={() => setValue( String( Math.min( max, ( n || 0 ) + 1 ) ) )}>＋</Button>
                    <Button variant="ghost" size="sm" onClick={() => setValue( String( max ) )} disabled={max < 1}>最大</Button>
                </div>
                { preview && (
                    <p className="text-sm">合計 <b>+{preview.total} XP</b>{ r.kind !== "ingredient" && preview.last < preview.total / n ? `（満腹度で効率が下がり、最後の1個は +${preview.last} XP）` : "" }</p>
                )}
                { !valid && value !== "" && <p className="text-sm text-destructive">個数は1〜{Math.max( 1, max )}で入力してください。</p> }
                <DialogFooter>
                    { busy && <Spinner className="self-center" aria-label="処理中"/> }
                    <Button variant="outline" onClick={onClose} disabled={busy}>キャンセル</Button>
                    <Button onClick={() => valid && onFeed( { ...r, quantity: n } )} disabled={!valid || busy}>あげる</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}
