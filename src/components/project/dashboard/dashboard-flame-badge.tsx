"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { INVENTORY_CONFIG } from "@/lib/inventory/config";
import type { StreakStatus } from "@/lib/rewards/streaks";
import { cn } from "@/lib/utils";

/** Next multiple of `every` above `n`. */
const nextMultiple = ( n: number, every: number ) => ( Math.floor( n / every ) + 1 ) * every;

type Props = {
    streak: StreakStatus;
    dailyStreak: number;
    className?: string;
};

/**
 * Figma `LV` badge (flame + number) next to the dashboard buttons. The number is the project streak; the pop-up
 * (the former 連続記録 card) shows the project streak, today's task streak and the next loot milestones.
 */
export default function DashboardFlameBadge( { streak, dailyStreak, className }: Props ) {

    const c = INVENTORY_CONFIG;
    const nextDiscovery = nextMultiple( streak.effective, c.streakDiscoveryEvery );
    const nextEnhancement = nextMultiple( streak.effective, c.streakEnhancementEvery );
    const nextRecipe = nextMultiple( dailyStreak, c.dailyRecipeEvery );
    const nextBundle = nextMultiple( dailyStreak, c.dailyRecipeIngredientEvery );

    return (

        <Popover>

            <PopoverTrigger
                aria-label={`連続記録 プロジェクト連続日数 ${streak.effective}日`}
                className={cn( "relative inline-flex size-[clamp(2.75rem,3.4vw,4.1rem)] shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50", className )}
            >
                {/* the brand flame, filled with the badge's teal gradient (a mask keeps the exact shape of the logo) */}
                <span aria-hidden className="absolute inset-[6%] bg-linear-to-b from-[#8af0d9] to-teal" style={{ mask: "url(/shell/nav/logo.svg) center / contain no-repeat", WebkitMask: "url(/shell/nav/logo.svg) center / contain no-repeat" }}/>
                <span aria-hidden className="absolute right-0 bottom-0 flex size-[44%] items-center justify-center rounded-full bg-deep/80 text-[clamp(.65rem,.83vw,1rem)] font-black text-white">
                    {streak.effective}
                </span>
            </PopoverTrigger>

            <PopoverContent side="top" align="start" className="w-80 gap-3 p-4">

                <p className="text-sm font-semibold">連続記録</p>

                <div className="grid grid-cols-2 gap-2">

                    <div className="flex flex-col gap-1 rounded-xl bg-selected px-3 py-2">
                        <span className="text-xs text-muted-foreground">プロジェクト連続日数</span>
                        <span className="text-xl font-semibold tabular-nums">
                            {streak.effective}日
                            { streak.bonus > 0 && <span className="ml-1 text-xs font-normal text-teal">+{streak.bonus} 回復</span> }
                        </span>
                        <span className="text-[11px] text-muted-foreground">{nextDiscovery}日で発見 ・ {nextEnhancement}日で強化アイテム</span>
                        { streak.lost >= c.streakRestoreMinLost && !streak.restored && (
                            <span className="text-[11px] text-highlight">途切れた{streak.lost}日分は強化アイテムで回復できます</span>
                        ) }
                    </div>

                    <div className="flex flex-col gap-1 rounded-xl bg-selected px-3 py-2">
                        <span className="text-xs text-muted-foreground">今日の連続タスク</span>
                        <span className="text-xl font-semibold tabular-nums">{dailyStreak}件</span>
                        <span className="text-[11px] text-muted-foreground">
                            { nextRecipe === nextBundle ? `${nextBundle}件目でレシピ＋食材` : `${nextRecipe}件目でレシピ ・ ${nextBundle}件目でレシピ＋食材` }
                        </span>
                    </div>

                </div>

            </PopoverContent>

        </Popover>

    );

}
