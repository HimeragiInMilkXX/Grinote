"use client"

import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import { appMenuHiddenAtom } from "@/components/navigation/app-menu";
import HideProjectNav from "@/components/navigation/hide-project-nav";
import RiveCharacter, { type RiveCharacterHandle } from "@/components/rive/rive-character";
import CharacterXPBar, { type CharacterXPBarHandle } from "@/components/project/character/character-xp-bar";
import { formatMinutes } from "@/components/project/journey/format";
import { buildLevelCurve, getLevelState } from "@/lib/character/level";
import type { ProjectCharacter } from "@/lib/character/roster";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { useSetAtom } from "jotai";
import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

const DATA_TILE = "flex h-[61px] w-full max-w-[15.75rem] items-center justify-between gap-2 bg-surface-row px-5 text-[clamp(.95rem,1.04vw,1.25rem)] whitespace-nowrap text-white";
const NAV_BUTTON = "flex h-[clamp(2.75rem,5.2dvh,3.5rem)] w-[clamp(9.5rem,10.1vw,12.125rem)] items-center justify-center px-3 text-[clamp(.95rem,1.04vw,1.25rem)] font-medium whitespace-nowrap text-white outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50";

export type RejectedViewData = {
    character: ProjectCharacter;
    characterName: string;
    givenName: string;
    initTotalXp: number;
    progressPercent: number | null;
};

/**
 * Figma `Page / Project / Spontaneous / Rejected` (`2228:7509`, Q137):
 * Built like `Task / Complete` with real Rive character, Lv/XP bar (no XP gain), real `全体進捗` + `+0%`,
 * real `作業時間` (+ estimate delta), rejection reason box, and `育成へ` / `ホーム` buttons.
 */
export default function SpontaneousRejectedScreen( {
    projectId,
    taskName,
    reason,
    workMinutes,
    deltaMinutes,
    data,
}: {
    projectId: string;
    taskName: string;
    reason: string;
    workMinutes: number;
    deltaMinutes: number | null;
    data: RejectedViewData;
} ) {

    const setAppMenuHidden = useSetAtom( appMenuHiddenAtom );
    const riveRef = useRef<RiveCharacterHandle>( null );
    const xpBarRef = useRef<CharacterXPBarHandle>( null );
    useEffect( () => {
        setAppMenuHidden( true );
        return () => setAppMenuHidden( false );
    }, [ setAppMenuHidden ] );

    const level = getLevelState( data.initTotalXp, buildLevelCurve( data.character.characters?.growth_step ) ).level;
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
            <Link href={dashboard} className="absolute bottom-[5%] left-[4%] z-10 text-[clamp(.85rem,.95vw,1.15rem)] text-white/70 outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50">
                {`< ダッシュボードへ`}
            </Link>

            <TrapeziumPanel shape="complete" contentClassName="flex flex-col items-end justify-center pr-[4.7vw] pl-[3vw]">
                <div className="flex w-full max-w-[44.125rem] flex-col items-end gap-[clamp(1.25rem,3dvh,2rem)]">
                    <header className="flex w-full flex-col items-end gap-4 text-right">
                        <h1 className="text-[clamp(2.25rem,3.33vw,4rem)] leading-tight font-black text-white">お疲れさん！</h1>
                        <p className="text-[clamp(1rem,1.04vw,1.25rem)] font-bold text-white/90 wrap-anywhere">
                            「{taskName}」は目標との関連が確認できず記録されませんでした
                        </p>
                    </header>

                    <section aria-label="タスクデータ" className="flex w-full flex-col items-end gap-4">
                        <h2 className="text-[clamp(1rem,1.25vw,1.5rem)] font-extralight text-white">ー タスクデータ</h2>
                        <div className="flex w-full justify-end gap-2.5">
                            { data.progressPercent !== null && (
                                <div className={DATA_TILE}>
                                    <span>全体進捗：{data.progressPercent}%</span>
                                    <span className="text-[clamp(.75rem,.78vw,.95rem)] text-white/70">+0%</span>
                                </div>
                            ) }
                            <div className={DATA_TILE}>
                                <span>作業時間：{formatMinutes( workMinutes, "0分" )}</span>
                                { deltaMinutes !== null && deltaMinutes !== 0 && (
                                    <span className={deltaMinutes < 0 ? "text-[clamp(.75rem,.78vw,.95rem)] text-destructive" : "text-[clamp(.75rem,.78vw,.95rem)] text-warning"} title="予定時間との差">
                                        { deltaMinutes > 0 ? "+" : "-" }{formatMinutes( Math.abs( deltaMinutes ), "0分" )}
                                    </span>
                                ) }
                            </div>
                        </div>
                    </section>

                    <section aria-label="記録されなかった理由" className="flex w-full flex-col items-end gap-3.5">
                        <h2 className="text-[clamp(1rem,1.25vw,1.5rem)] font-extralight text-white">ー 記録されなかった理由</h2>
                        <div className="w-full max-w-[37rem] bg-surface-row px-5 py-[18px] text-right text-[clamp(.95rem,.89vw,1.0625rem)] leading-relaxed text-white/92">
                            <p className="whitespace-pre-wrap wrap-anywhere">{stripTrailingPeriods( reason )}</p>
                            <p className="mt-1 text-white/75">経験値とアイテムはなく、今日のタスク連続記録にも影響しません</p>
                        </div>
                    </section>

                    <nav aria-label="次へ" className="flex flex-wrap items-center justify-end gap-[13px] pt-1">
                        <Link href={`/project/${projectId}/character`} className={`${NAV_BUTTON} bg-dark/80 hover:bg-deep`}>育成へ</Link>
                        <Link href={dashboard} className={`${NAV_BUTTON} bg-dark hover:bg-deep`}>ホーム</Link>
                    </nav>
                </div>
            </TrapeziumPanel>

            {/* Left: character artwork + name + XP bar */}
            <section aria-label="キャラクター" className="absolute inset-y-0 left-[4vw] flex w-[min(40vw,calc(42vw-4vw))] flex-col items-center justify-center gap-[1.4dvh] pr-[1vw]">
                <RiveCharacter ref={riveRef} character={data.character.characters} level={level} className="h-[46dvh] w-[min(37.7vw,66dvh)]"/>
                <h2 className="text-center text-[clamp(1.75rem,3.33vw,4rem)] leading-tight font-normal text-white">
                    {data.characterName} ー <span className="font-black text-teal">{data.givenName}</span>
                </h2>
                <div className="w-[min(30.9vw,60dvh)]">
                    <CharacterXPBar ref={xpBarRef} appearance="figma" initTotalXp={data.initTotalXp} growth_step={data.character.characters.growth_step}/>
                </div>
            </section>
        </ProjectScene>
    );

}
