import Link from "next/link";
import { Flame, ListChecks, Sparkles } from "lucide-react";
import { INVENTORY_CONFIG } from "@/lib/inventory/config";
import type { StreakStatus } from "@/lib/rewards/streaks";

/** Next multiple of `every` above `n`. */
const nextMultiple = ( n: number, every: number ) => ( Math.floor( n / every ) + 1 ) * every;

interface ProjectDashboardStreaksProps {
    projectId: string;
    streak: StreakStatus;
    dailyStreak: number;
    unclaimed: number;
}

/** Project streak (with restores) and today's task streak, with the next loot milestones. */
export default function ProjectDashboardStreaks( { projectId, streak, dailyStreak, unclaimed }: ProjectDashboardStreaksProps ) {

    const c = INVENTORY_CONFIG;
    const nextDiscovery = nextMultiple( streak.effective, c.streakDiscoveryEvery );
    const nextEnhancement = nextMultiple( streak.effective, c.streakEnhancementEvery );
    const nextRecipe = nextMultiple( dailyStreak, c.dailyRecipeEvery );
    const nextBundle = nextMultiple( dailyStreak, c.dailyRecipeIngredientEvery );

    return (
        <div className="flex flex-col gap-2 rounded-2xl border bg-card p-3">
            <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">連続記録</span>
                { unclaimed > 0 && (
                    <Link href={`/project/${projectId}/character`} className="rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">
                        郵便箱に未受け取り {unclaimed}
                    </Link>
                ) }
            </div>
            <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1 rounded-xl bg-muted/60 px-3 py-2">
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Flame className="size-3.5 text-orange-500"/> プロジェクト連続日数</span>
                    <span className="text-xl font-semibold tabular-nums">
                        {streak.effective}日
                        { streak.bonus > 0 && <span className="ml-1 inline-flex items-center gap-0.5 text-xs font-normal text-emerald-700"><Sparkles className="size-3"/>+{streak.bonus} 回復</span> }
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                        {nextDiscovery}日で発見 ・ {nextEnhancement}日で強化アイテム
                    </span>
                    { streak.lost >= c.streakRestoreMinLost && !streak.restored && (
                        <span className="text-[11px] text-orange-700">途切れた{streak.lost}日分は強化アイテムで回復できます</span>
                    ) }
                </div>
                <div className="flex flex-col gap-1 rounded-xl bg-muted/60 px-3 py-2">
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><ListChecks className="size-3.5 text-sky-600"/> 今日の連続タスク</span>
                    <span className="text-xl font-semibold tabular-nums">{dailyStreak}件</span>
                    <span className="text-[11px] text-muted-foreground">
                        { nextRecipe === nextBundle ? `${nextBundle}件目でレシピ＋食材` : `${nextRecipe}件目でレシピ ・ ${nextBundle}件目でレシピ＋食材` }
                    </span>
                </div>
            </div>
        </div>
    );

}
