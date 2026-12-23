"use client"

import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import { appMenuHiddenAtom } from "@/components/navigation/app-menu";
import HideProjectNav from "@/components/navigation/hide-project-nav";
import TaskCompleteCharacter from "@/components/project/character/task-complete-character";
import TaskCompleteRewards from "@/components/project/task-complete/task-complete-rewards";
import type { ProjectCharacter } from "@/lib/character/roster";
import type { InventoryView } from "@/lib/inventory/data";
import type { TaskLoot } from "@/lib/inventory/loot";
import type { TaskRewardBreakdown } from "@/lib/rewards/breakdown";
import type { OnAirRecord } from "@/types/records";
import { formatMinutes } from "@/components/project/journey/format";
import { useSetAtom } from "jotai";
import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";

const DATA_TILE = "flex h-[61px] flex-1 items-center justify-center gap-2 bg-surface-row px-3 text-[clamp(.95rem,1.04vw,1.25rem)] whitespace-nowrap text-white";
const NAV_BUTTON = "flex h-[clamp(2.75rem,5.2dvh,3.5rem)] flex-1 items-center justify-center px-3 text-[clamp(.9rem,1.04vw,1.25rem)] font-medium whitespace-nowrap text-white outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50";

type Props = {
    projectId: string;
    record: OnAirRecord;
    taskName: string;
    character: ProjectCharacter;
    characterName: string;
    givenName: string;
    initTotalXp: number;
    xpGained: number;
    breakdown: TaskRewardBreakdown | null;
    /** XP of this task, bonus XP included */
    xp: number;
    loot: TaskLoot | null;
    inventory: InventoryView | null;
    firstView: boolean;
    /** progress of the phase after this task, and what this task added (null: the phase has no tasks) */
    progress: { percent: number; delta: number } | null;
    /** focus time of the task and how it compares with the estimate (minutes) */
    work: { minutes: number; deltaMinutes: number | null };
    /** the disabled 次の一手 prompt */
    extra?: ReactNode;
};

/**
 * Figma `Page / Task / Complete / FullRewards`: the celebrating character on the left; the thanks, two task numbers, the
 * rolling row of rewards and the way out on the diagonal panel. Nothing here writes XP: it was awarded when the report was confirmed.
 */
export default function TaskCompleteScreen( { projectId, record, taskName, character, characterName, givenName, initTotalXp, xpGained, breakdown, xp, loot, inventory, firstView, progress, work, extra }: Props ) {

    const setAppMenuHidden = useSetAtom( appMenuHiddenAtom );

    useEffect( () => {
        setAppMenuHidden( true );
        return () => setAppMenuHidden( false );
    }, [ setAppMenuHidden ] );

    const dashboard = `/project/${projectId}/dashboard`;

    return (

        <ProjectScene>

            <HideProjectNav/>

            <Link href={dashboard} aria-label="ダッシュボードへ" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
            </Link>
            <Link href={dashboard} aria-label="閉じてダッシュボードへ" className="absolute top-[6.4%] right-[3.8%] z-10 text-white outline-none hover:text-white/70 focus-visible:ring-3 focus-visible:ring-ring/50">
                <X className="size-[clamp(1.75rem,2.1vw,2.5rem)]" strokeWidth={2.2}/>
            </Link>
            <Link href={dashboard} className="absolute bottom-[5%] left-[4%] z-10 text-[clamp(.85rem,.95vw,1.15rem)] text-white/55 outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50">
                {`< ダッシュボードへ`}
            </Link>

            <TrapeziumPanel shape="complete" contentClassName="flex flex-col items-end pt-[17dvh] pr-[4.7vw] pl-[3vw]">

                <h1 className="text-[clamp(2.25rem,3.33vw,4rem)] leading-tight font-black text-white">お疲れさん！</h1>

                <p className="mt-[2.6dvh] text-right text-[clamp(1rem,1.25vw,1.5rem)] leading-snug text-white">
                    <b className="font-extrabold text-teal">「{taskName}」</b>の目標に向けて頑張りましたね！
                </p>

                <section aria-label="タスクデータ" className="mt-[5dvh] flex w-full flex-col items-end gap-[1.4dvh]">
                    <h2 className="text-[clamp(1rem,1.25vw,1.5rem)] font-extralight text-white">ー タスクデータ</h2>
                    <div className="flex w-full max-w-[32.5rem] gap-2.5">
                        { progress && (
                            <div className={DATA_TILE}>
                                <span>全体進捗：{progress.percent}%</span>
                                { progress.delta > 0 && <span className="text-[clamp(.7rem,.78vw,.95rem)] text-teal">+{progress.delta}%</span> }
                            </div>
                        ) }
                        <div className={DATA_TILE}>
                            <span>作業時間：{ formatMinutes( work.minutes, "0分" ) }</span>
                            { work.deltaMinutes !== null && work.deltaMinutes !== 0 && (
                                <span className={ work.deltaMinutes < 0 ? "text-[clamp(.7rem,.78vw,.95rem)] text-teal" : "text-[clamp(.7rem,.78vw,.95rem)] text-warning" } title="予定時間との差">
                                    { work.deltaMinutes > 0 ? "+" : "-" }{ formatMinutes( Math.abs( work.deltaMinutes ), "0分" ) }
                                </span>
                            ) }
                        </div>
                    </div>
                </section>

                <section aria-label="リソース報酬" className="mt-[4.4dvh] -ml-[3.5vw] flex w-[calc(100%+3.5vw)] flex-col items-end gap-[1.4dvh]">
                    <h2 className="text-[clamp(1rem,1.25vw,1.5rem)] font-extralight text-white">ー リソース報酬</h2>
                    <TaskCompleteRewards projectId={projectId} recordId={record.id} breakdown={breakdown} xp={xp} loot={loot} view={inventory} autoOpen={firstView}/>
                </section>

                <nav aria-label="次へ" className="mt-[4dvh] flex w-full max-w-[25rem] gap-[.7vw]">
                    <Link href={`/project/${projectId}/character`} className={`${NAV_BUTTON} bg-dark hover:bg-deep`}>キャラクターへ</Link>
                    <Link href={dashboard} className={`${NAV_BUTTON} bg-dark/80 hover:bg-deep`}>ダッシュボードへ</Link>
                </nav>

                { extra }

            </TrapeziumPanel>

            {/* left: the character */}
            <section aria-label="キャラクター" className="absolute inset-y-0 left-[4vw] flex w-[min(40vw,calc(42vw-4vw))] flex-col items-center justify-center pr-[1vw]">
                <TaskCompleteCharacter record={record} character={character} initTotalXp={initTotalXp} xpGained={xpGained} characterName={characterName} givenName={givenName}/>
            </section>

        </ProjectScene>

    );

}
