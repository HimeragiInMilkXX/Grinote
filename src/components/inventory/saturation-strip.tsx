"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { INVENTORY_CONFIG } from "@/lib/inventory/config";
import { FOOD_CATEGORIES, FOOD_CATEGORY_KEYS, FOODS } from "@/lib/inventory/catalog";
import { minutesToNextDecay, type InventoryState } from "@/lib/inventory/state";
import { cn } from "@/lib/utils";

const tone = ( value: number ) => value >= 60 ? "bg-rose-500" : value >= 30 ? "bg-amber-400" : "bg-emerald-400";

/** Small blocks with the saturation of every food category. */
export function SaturationStrip( { state, now }: { state: InventoryState; now: Date } ) {

    const nextDecay = minutesToNextDecay( state, now );
    const c = INVENTORY_CONFIG;

    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">満腹度</h3>
                <span className="text-xs text-muted-foreground">
                    1時間ごと・タスク完了ごとに -{c.saturationDecayPerHour}{ nextDecay !== null ? `（次の回復まで${nextDecay}分）` : "" }
                </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                { FOOD_CATEGORY_KEYS.map( category => {
                    const s = state.saturation[category];
                    const efficiency = 100 - s.value;
                    const foods = FOODS.filter( f => f.category === category ).map( f => f.name ).join( "・" );
                    return (
                        <Tooltip key={category}>
                            <TooltipTrigger render={<div className="flex flex-col gap-1 rounded-lg border bg-card px-2 py-1.5 text-xs cursor-default"/>}>
                                <span className="flex items-center justify-between gap-1">
                                    <span>{FOOD_CATEGORIES[category].icon} {FOOD_CATEGORIES[category].name}</span>
                                    <span className="tabular-nums font-semibold">{s.value}</span>
                                </span>
                                <span className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                    <span className={cn( "block h-full rounded-full", tone( s.value ) )} style={{ width: `${( s.value / c.saturationMax ) * 100}%` }}/>
                                </span>
                                <span className="text-[10px] text-muted-foreground">効率 {efficiency}%</span>
                            </TooltipTrigger>
                            <TooltipContent>
                                <div className="flex flex-col gap-0.5">
                                    <span className="font-semibold">{FOOD_CATEGORIES[category].name}（{foods}）</span>
                                    <span>満腹度 {s.value} / {c.saturationMax} → XP効率 {efficiency}%</span>
                                    <span>同じカテゴリを{c.saturationFeedsPerStep}回食べるごとに +{c.saturationStep}（次まであと{Math.max( 0, c.saturationFeedsPerStep - s.progress ).toFixed( s.progress % 1 ? 1 : 0 )}回）</span>
                                </div>
                            </TooltipContent>
                        </Tooltip>
                    );
                } ) }
            </div>
            { state.gainReduction && (
                <p className="text-xs text-emerald-700">次の{state.gainReduction.feeds}回の食事は満腹度の上がり方が{Math.round( state.gainReduction.factor * 100 )}%</p>
            )}
        </div>
    );

}
