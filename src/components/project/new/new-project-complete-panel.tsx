"use client";

import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import CharacterXPBar, { type CharacterXPBarHandle } from "@/components/project/character/character-xp-bar";
import RiveCharacter, { type RiveCharacterHandle } from "@/components/rive/rive-character";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import Link from "next/link";
import { useRef } from "react";
import { WizardLogo } from "./wizard-chrome";

interface NewProjectCompletePanelProps {

    project: Project;

}

/**
 * Figma `Page / Setup / Complete` (2009:8919):
 * left plum scene with decorative logo, Rive character (Lv.1), naming caption & XP bar;
 * right diagonal panel (`complete` shape) with プロジェクト作成完了！, goal message and teal ロードマップを作りましょう CTA.
 * No AppMenu or dashboard escape link: users must complete the roadmap first.
 */
const NewProjectCompletePanel = ( { project }: NewProjectCompletePanelProps ) => {

    const riveRef = useRef<RiveCharacterHandle>( null );
    const xpBarRef = useRef<CharacterXPBarHandle>( null );

    const active = project.activeCharacter;
    const catalogName = active.characters.name;
    const goalText = stripTrailingPeriods( project.final_goal );

    return (
        <ProjectScene>

            {/* Non-interactive brand mark (no dashboard escape link) */}
            <WizardLogo/>

            {/* Left plum area: Rive character + naming caption + Lv.1 XP bar */}
            <section
                aria-label="仲間のキャラクター"
                className="absolute inset-y-0 left-[clamp(1.5rem,5vw,6rem)] z-1 flex w-[clamp(18rem,38vw,45.5rem)] flex-col items-center justify-center"
            >
                <RiveCharacter
                    ref={riveRef}
                    character={active.characters}
                    level={active.level}
                    onMouseDown={() => riveRef.current?.react( Math.random() < 0.5 ? "happy" : "encouraged" )}
                    className="size-[min(48dvh,35vw)] cursor-pointer"
                />

                <p className="mt-[clamp(1.25rem,3dvh,2.25rem)] text-center text-[clamp(.95rem,1.25vw,1.5rem)] leading-relaxed text-white">
                    新生の{catalogName}に{" "}
                    <span className="font-black text-teal">{active.given_name}</span>{" "}
                    を名付けた！素敵な名前ですね
                    <br/>
                    一緒に成長していきましょう！
                </p>

                <div className="mt-[clamp(1.25rem,3.2dvh,2.5rem)] w-[min(28vw,32rem)]">
                    <CharacterXPBar
                        ref={xpBarRef}
                        appearance="figma"
                        growth_step={active.characters.growth_step}
                        initTotalXp={Number( active.growth_xp ) || 0}
                    />
                </div>
            </section>

            {/* Right diagonal panel (Figma `Rectangle 27`, 1114px wide from x = 806 = `complete` shape) */}
            <TrapeziumPanel
                shape="complete"
                contentClassName="flex flex-col items-end justify-center pl-[clamp(1rem,2vw,2.5rem)] pr-[clamp(1.75rem,4.5vw,5.5rem)]"
            >
                <h1 className="whitespace-nowrap text-right text-[clamp(1.75rem,3vw,3.75rem)] leading-tight font-black text-white">
                    プロジェクト作成完了！
                </h1>

                <p className="mt-[clamp(1rem,2.6dvh,1.875rem)] max-w-full text-right text-[clamp(.95rem,1.2vw,1.5rem)] leading-relaxed text-balance text-white">
                    <span className="font-extrabold text-teal">「{goalText}」</span>
                    <span className="inline-block">の目標に向けて頑張りましょう</span>
                </p>

                <Link
                    href={`/project/${project.id}/roadmap-counselling`}
                    className="mt-[clamp(1.75rem,4.5dvh,3rem)] flex h-[clamp(2.875rem,5.18dvh,3.5rem)] min-w-[clamp(14rem,16.5vw,19.8rem)] items-center justify-center bg-teal px-6 text-center text-[clamp(1.05rem,1.25vw,1.5rem)] font-medium whitespace-nowrap text-white outline-none transition-colors hover:bg-teal/90 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                    ロードマップを作りましょう
                </Link>
            </TrapeziumPanel>

        </ProjectScene>
    );

};

export default NewProjectCompletePanel;
