"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
    FOOD_BY_KEY, FOOD_CATEGORIES, INGREDIENT_BY_KEY, RECIPE_BY_KEY, itemImage, recipesUsing, type RecipeDef,
} from "@/lib/inventory/catalog";
import { applyFeed, cookableCount, MAX_FEED_QUANTITY, previewNextUnit, recipeXp, recommendedRecipe, type FeedRequest } from "@/lib/inventory/feeding";
import { PREFERENCE_LABEL, preferenceOf, quantityOf, type CharacterPreferences, type InventoryState } from "@/lib/inventory/state";
import { INVENTORY_CONFIG } from "@/lib/inventory/config";
import { NoticeCard, PreviewCard, PreviewTitle, StepperButton } from "./dialog-parts";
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

/** Popup of a food or an ingredient (Figma `FeedConfirmAndResult`): attributes, preference, saturation, recipe advice, feed buttons. */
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
            <DialogContent className="sm:max-w-[520px]">

                <DialogHeader>
                    <div className="flex items-center gap-3 pr-8">
                        <Image src={itemImage( t.kind, t.key )} alt="" width={64} height={64} className="size-16 shrink-0"/>
                        <div className="flex min-w-0 flex-col gap-1">
                            <DialogTitle className="flex flex-wrap items-center gap-2">
                                {item.name}を食べさせる
                                { preference && <span className={cn( "rounded-full px-2 text-[11px] font-semibold", PREFERENCE_BADGE[preference].className )}>{PREFERENCE_LABEL[preference]}</span> }
                            </DialogTitle>
                            <DialogDescription className="text-[13px] text-white/85">{item.description}</DialogDescription>
                            <span className="text-[11px] text-white/60">所持 {qty} 個{ food ? ` ・ カテゴリ: ${FOOD_CATEGORIES[food.category].icon} ${FOOD_CATEGORIES[food.category].name}` : " ・ 補助食材" }</span>
                        </div>
                    </div>
                </DialogHeader>

                <PreviewCard>
                    <PreviewTitle>
                        次の1個のXP：{unit ? `+${unit.xp} XP` : "-"}
                        { preference && unit && `（${PREFERENCE_LABEL[ unit.preference ?? preference ]}・×${INVENTORY_CONFIG.preferenceMultiplier[ unit.preference ?? preference ].toFixed( 2 )}）` }
                    </PreviewTitle>
                    { food && saturation
                        ? <p>満腹度 / 効率：{saturation.value} / {100 - saturation.value}%{ unit?.saturationAfter != null && unit.saturationAfter !== saturation.value && `（食べた後 ${unit.saturationAfter}）` }</p>
                        : <p>満腹度：影響なし</p> }
                    { unit?.effectUsed && <p className="text-teal">発動中の効果：{ unit.preference ? `${PREFERENCE_LABEL[ unit.preference ]}として食べる` : "適用中" }</p> }
                </PreviewCard>

                { !isFood && (
                    <NoticeCard title="そのまま食べるのはもったいない！">
                        <p>補助食材だけだと +{INVENTORY_CONFIG.ingredientXp} XP しかもらえません</p>
                        <p>レシピで基本の食べ物と組み合わせるとXPが大きく増えて特別な効果もつきます。レシピを手に入れるまで取っておくのがおすすめです</p>
                    </NoticeCard>
                )}

                { recommended ? (
                    <RecipeSuggestion recipe={recommended} state={state} prefs={prefs} busy={busy}
                        onCook={() => onFeed( { kind: "recipe", key: recommended.key, quantity: 1 } )}
                        onCustom={() => onCustom( { kind: "recipe", key: recommended.key } )}/>
                ) : recipes.length > 0 && (
                    <div className="flex flex-col gap-1.5 rounded-lg bg-selected px-3.5 py-3 text-xs">
                        <span className="font-semibold text-white">この食材を使うレシピ</span>
                        { recipes.map( r => {
                            const owned = state.recipes.includes( r.key );
                            const partner = r.food === t.key ? INGREDIENT_BY_KEY.get( r.ingredient )!.name : FOOD_BY_KEY.get( r.food )!.name;
                            return (
                                <span key={r.key} className="flex items-center gap-2 text-white/85">
                                    <Image src={itemImage( "recipe", r.key )} alt="" width={24} height={24} className={owned ? "" : "grayscale opacity-60"}/>
                                    { owned ? r.name : "？？？（未収得のレシピ）" }
                                    <span className="text-white/55">＋{partner}</span>
                                    { owned && <span className="ml-auto text-white/55">材料が足りません</span> }
                                </span>
                            );
                        } ) }
                    </div>
                )}

                <DialogFooter className="items-center gap-2.5">

                    { busy && <Spinner className="self-center" aria-label="処理中"/> }
                    <Button size="modal" variant="secondary" onClick={onClose} disabled={busy}>キャンセル</Button>
                    <Button size="modal" variant="secondary" onClick={() => onCustom( { kind: t.kind, key: t.key } )} disabled={busy || qty < 1}>個数を指定</Button>
                    <Button size="modal" onClick={() => onFeed( { kind: t.kind, key: t.key, quantity: 1 } )} disabled={busy || qty < 1}>1個あげる</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}

function RecipeSuggestion( { recipe, state, prefs, busy, onCook, onCustom }: { recipe: RecipeDef; state: InventoryState; prefs: CharacterPreferences; busy: boolean; onCook: () => void; onCustom: () => void } ) {

    const unit = previewNextUnit( state, { kind: "recipe", key: recipe.key }, prefs );

    return (
        <div className="flex flex-col gap-2.5 rounded-lg border border-teal/50 bg-selected px-3.5 py-3">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-teal"><ChefHat aria-hidden className="size-4"/> おすすめ: レシピで食べさせよう</span>
            <div className="flex items-center gap-3">
                <Image src={itemImage( "recipe", recipe.key )} alt="" width={48} height={48}/>
                <div className="flex flex-col gap-0.5 text-xs">
                    <span className="text-[13px] font-semibold text-white">{recipe.name}</span>
                    <span className="text-white/60">
                        {FOOD_BY_KEY.get( recipe.food )!.name} ＋ {INGREDIENT_BY_KEY.get( recipe.ingredient )!.name} ・ ボーナス +{Math.round( recipe.bonus * 100 )}%
                    </span>
                    <span className="text-white/85">次の1皿: <b className="text-teal">+{unit?.xp ?? recipeXp( recipe, prefs )} XP</b>（作れる数 {cookableCount( state, recipe )}）</span>
                </div>
            </div>
            <div className="flex gap-2">
                <Button size="modal" className="grow" onClick={onCook} disabled={busy}><ChefHat/> レシピで与える</Button>
                <Button size="modal" variant="secondary" onClick={onCustom} disabled={busy}>個数を指定</Button>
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

/** Figma `FeedCustomQuantity`: − n ＋ stepper with a live XP preview that includes saturation. */
export function QuantityDialog( { request, state, prefs, busy, onClose, onFeed }: QuantityDialogProps ) {

    const [ value, setValue ] = useState( "1" );
    const [ shown, setShown ] = useState( request );
    useEffect( () => { if( request ) { setShown( request ); setValue( "1" ); } }, [ request ] );

    const r = request ?? shown;
    if( !r ) return null;

    const recipe = r.kind === "recipe" ? RECIPE_BY_KEY.get( r.key ) : undefined;
    const max = Math.min( MAX_FEED_QUANTITY, recipe ? cookableCount( state, recipe ) : quantityOf( state, r.key ) );
    const name = recipe?.name ?? FOOD_BY_KEY.get( r.key )?.name ?? INGREDIENT_BY_KEY.get( r.key )?.name ?? r.key;
    const kindLabel = r.kind === "recipe" ? "レシピ" : r.kind === "ingredient" ? "補助食材" : "基本の食べ物";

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
            <DialogContent className="sm:max-w-[520px]">
                <DialogHeader>
                    <DialogTitle>個数を指定して与える</DialogTitle>
                    <DialogDescription className="text-xs text-white/85">「{name}」（{kindLabel}） ・ { r.kind === "recipe" ? `作れる数 ${max} 個` : `所持 ${quantityOf( state, r.key )} 個` }</DialogDescription>
                </DialogHeader>

                <div className="flex items-center justify-center gap-5 rounded-lg bg-selected px-4 py-2.5">
                    <StepperButton label="1つ減らす" className="text-lg" disabled={n <= 1 || busy} onClick={() => setValue( String( Math.max( 1, ( n || 1 ) - 1 ) ) )}>−</StepperButton>
                    <input type="number" min={1} max={max} value={value} onChange={e => setValue( e.target.value )} aria-label="個数"
                        autoComplete="off" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"
                        className="w-14 [appearance:textfield] bg-transparent text-center text-lg font-bold text-teal tabular-nums outline-none focus-visible:underline [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"/>
                    <StepperButton label="1つ増やす" className="text-lg" disabled={n >= max || busy} onClick={() => setValue( String( Math.min( max, ( n || 0 ) + 1 ) ) )}>＋</StepperButton>
                    <button type="button" onClick={() => setValue( String( max ) )} disabled={max < 1 || busy}
                        className="cursor-pointer text-xs font-medium text-white/60 outline-none hover:text-white focus-visible:underline disabled:cursor-not-allowed disabled:opacity-35">最大</button>
                </div>

                { r.kind === "ingredient" && (
                    <NoticeCard title="そのまま食べるのはもったいない！">
                        <p>補助食材だけだと +{INVENTORY_CONFIG.ingredientXp} XP しかもらえません</p>
                        <p>レシピで基本の食べ物と組み合わせるとXPが大きく増えます</p>
                    </NoticeCard>
                )}

                { preview && r.kind !== "ingredient" && preview.last < preview.total / n && (
                    <p className="text-xs text-white/75">満腹度で効率が下がり、最後の1個は +{preview.last} XP になります。</p>
                )}
                { !valid && value !== "" && <p role="alert" className="text-xs text-destructive">個数は1〜{Math.max( 1, max )}で入力してください。</p> }

                <DialogFooter className="items-center gap-2.5">
                    { busy && <Spinner className="self-center" aria-label="処理中"/> }
                    <Button size="modal" variant="secondary" onClick={onClose} disabled={busy}>キャンセル</Button>
                    <Button size="modal" onClick={() => valid && onFeed( { ...r, quantity: n } )} disabled={!valid || busy}>
                        { valid ? `${n}個あげる${ preview ? `（+${preview.total} XP）` : "" }` : "あげる" }
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}
