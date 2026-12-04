"use client";

import Image from "next/image";
import { Gift } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { ENHANCEMENT_BY_KEY, itemImage, itemName, RARITY_LABEL } from "@/lib/inventory/catalog";
import { LOOT_SOURCE_LABEL, type ResolvedGrant, type TaskLoot } from "@/lib/inventory/loot";
import { cn } from "@/lib/utils";

const pct = ( x: number ) => `${Math.round( x * 100 )}%`;

/** Short text of one grant (history, journey header). */
export function grantLabel( g: ResolvedGrant ): string {

    const name = itemName( g.kind, g.key );
    switch( g.outcome ) {
        case "unlocked": return `${g.kind === "recipe" ? "レシピ" : "発見"}「${name}」`;
        case "converted_xp": return `${name}（重複→+${g.xp}XP）`;
        case "converted_enhancement": return `${name}（重複→強化アイテム）`;
        case "overflow": return `${name}（上限→食べ物${g.picks}つ選択）`;
        case "added_locked": return `${name}（未発見）`;
        default: return name;
    }

}

function outcomeNote( g: ResolvedGrant ): string | null {

    switch( g.outcome ) {
        case "unlocked": return "新しく覚えた！";
        case "converted_xp": return `すでに持っているので +${g.xp} XP に変換`;
        case "converted_enhancement": return "すでに持っている発見なので、強化アイテムに変換";
        case "overflow": return `所持上限なので、郵便箱で好きな食べ物を${g.picks}つ選べます`;
        case "added_locked": return "対応する発見がまだないので、今は使えません（保管）";
        default: return null;
    }

}

function rollNote( g: ResolvedGrant ): string | null {

    if( !g.roll ) return g.milestone ? ( g.source.startsWith( "streak" ) || g.source === "duplicate_discovery" ? `連続${g.milestone}日` : `今日${g.milestone}タスク目` ) : null;
    if( g.kind === "food" ) return `好物の確率 ${pct( g.roll.chance )} → ${g.roll.hit ? "好物！" : "ふつう/苦手"}`;
    return `レシピに合う確率 ${pct( g.roll.chance )} → ${g.roll.hit ? "当たり！" : "ランダム"}`;

}

/** What a completed task gave, and why (task_complete page, journey entries). */
export function TaskLootCard( { loot, compact = false }: { loot: TaskLoot; compact?: boolean } ) {

    const t = loot.timeBonus;

    return (
        <div className={cn( "flex flex-col gap-3", !compact && "rounded-2xl border bg-card p-4" )}>
            { !compact && <h3 className="flex items-center gap-2 font-semibold"><Gift className="size-5"/> 獲得したアイテム</h3> }

            <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-muted/60 px-2.5 py-1.5">
                    <span className="block text-muted-foreground">好物が出る確率（成果）</span>
                    <span className="font-semibold">{pct( loot.chances.food )}</span>
                </div>
                <div className="rounded-lg bg-muted/60 px-2.5 py-1.5">
                    <span className="block text-muted-foreground">レシピに合う食材の確率（{ loot.chances.ingredientBasis === "ai" ? "AI評価" : "AI分析なし" }）</span>
                    <span className="font-semibold">{pct( loot.chances.ingredient )}</span>
                </div>
            </div>

            {/* tiles fill the width, so every item stays visible without a long single column */}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
                { loot.grants.map( ( g, i ) => {
                    const note = outcomeNote( g );
                    const roll = rollNote( g );
                    const rarity = g.kind === "enhancement" ? ENHANCEMENT_BY_KEY.get( g.key )?.rarity : undefined;
                    return (
                        <li key={i} className="flex items-start gap-2 rounded-lg border bg-background px-2 py-1.5 text-sm" title={[ LOOT_SOURCE_LABEL[g.source], roll, note ].filter( Boolean ).join( " / " )}>
                            <Image src={itemImage( g.kind, g.key )} alt="" width={40} height={40} className={cn( "shrink-0", g.outcome === "added_locked" && "grayscale" )}/>
                            <div className="flex min-w-0 flex-col leading-snug">
                                <span className="font-medium">
                                    {itemName( g.kind, g.key )}
                                    { rarity && <span className="ml-1 text-xs text-amber-700">{RARITY_LABEL[rarity]}</span> }
                                </span>
                                <span className="text-[11px] text-muted-foreground">{LOOT_SOURCE_LABEL[g.source]}</span>
                                { roll && <span className="text-[11px] text-muted-foreground">{roll}</span> }
                                { note && <span className="text-[11px] text-orange-700">{note}</span> }
                            </div>
                        </li>
                    );
                } ) }
            </ul>

            { loot.bonusXp > 0 && <p className="text-sm">重複したレシピのボーナス: <b>+{loot.bonusXp} XP</b>（獲得XPに含まれています）</p> }

            <div className="flex flex-col gap-1 text-xs">
                <span className="flex justify-between">
                    <span>時間ボーナスの貯まり（{t.per}でレシピか発見を選べる）</span>
                    <span className="tabular-nums">+{t.gained.toFixed( 2 )} → {t.after.toFixed( 2 )} / {t.per}</span>
                </span>
                <Progress value={( t.after / t.per ) * 100}/>
                { t.choices > 0 && <span className="text-orange-700">時間ボーナスが貯まった！ 郵便箱でレシピか発見を{t.choices}つ選べます。</span> }
            </div>

            <p className="text-xs text-muted-foreground">
                連続日数 {loot.streak.before}→{loot.streak.after}日 ・ 今日の連続タスク {loot.dailyStreak} ・ 満腹度 −{loot.saturationDecay}
                { loot.effects.length > 0 && ` ・ 効果: ${loot.effects.map( e => `${ENHANCEMENT_BY_KEY.get( e.key )?.name}（+${pct( e.bonus )}、残り${e.remainingAfter}）` ).join( "、" )}` }
            </p>
        </div>
    );

}
