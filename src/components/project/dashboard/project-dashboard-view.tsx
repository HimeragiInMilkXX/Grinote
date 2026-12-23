"use client";

import ProjectDashboardCharacter from "@/components/project/character/project-dashboard-character";
import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import type { WeekDayProgress } from "@/lib/projects/week-progress";
import type { StreakStatus } from "@/lib/rewards/streaks";
import type { ScheduleEntry } from "@/lib/schedule/types";
import type { OnAirRecord } from "@/types/records";
import { cn } from "@/lib/utils";
import Link from "next/link";
import DashboardFlameBadge from "./dashboard-flame-badge";
import DashboardWeekList from "./dashboard-week-list";

type Props = {
    project: Project;
    activeTask: OnAirRecord | null;
    /** catalog name of the character (e.g. AXIOS) and the project's own name for it (オスカー) */
    characterName: string;
    givenName: string;
    level: number;
    /** progress inside the current level, 0–1 */
    xpProgress: number;
    streak: StreakStatus | null;
    dailyStreak: number;
    todayKey: string;
    startDayKey: string;
    initialDays: WeekDayProgress[];
    pendingByDay: Record<string, number>;
    todayEntries: ScheduleEntry[];
    blocked: boolean;
    canStartSpontaneous: boolean;
    /** the disabled NEXT_ACTION card, mounted only while its flag is on */
    extra?: React.ReactNode;
};

const BUTTON = "flex h-[clamp(2.75rem,5.2dvh,3.5rem)] items-center justify-center bg-[#33152a]/80 text-[clamp(1rem,1.25vw,1.5rem)] font-medium text-white outline-none transition-colors hover:bg-[#33152a] focus-visible:ring-3 focus-visible:ring-ring/50";

/** Figma `Page / Project / Dashboard`: the character with level and XP on the left, the week's progress on the diagonal panel. */
export default function ProjectDashboardView( { project, activeTask, characterName, givenName, level, xpProgress, streak, dailyStreak, todayKey, startDayKey, initialDays, pendingByDay, todayEntries, blocked, canStartSpontaneous, extra }: Props ) {

    const base = `/project/${project.id}`;

    return (

        <ProjectScene>

            <TrapeziumPanel shape="wide" contentClassName="flex flex-col pt-[11dvh] pr-[5vw] pl-[2.6vw]">

                <h1 className="self-end text-[clamp(1.75rem,2.5vw,3rem)] leading-normal font-medium whitespace-nowrap text-white"> プロセス・進捗 </h1>

                <div className="mt-[3.2dvh]">
                    <DashboardWeekList
                        projectId={project.id}
                        todayKey={todayKey}
                        startDayKey={startDayKey}
                        workDays={project.work_days ?? []}
                        initialDays={initialDays}
                        pendingByDay={pendingByDay}
                        todayEntries={todayEntries}
                        blocked={blocked}
                        canStartSpontaneous={canStartSpontaneous}
                    />
                </div>

                { extra }

            </TrapeziumPanel>

            {/* left: the character; the first column leaves room for the sidebar */}
            <section aria-label="キャラクター" className="absolute inset-y-0 left-(--nav-gutter) flex w-[min(44vw,calc(52.3vw-var(--nav-gutter)))] flex-col items-center justify-center gap-[1.4dvh] pr-[2vw]">

                <ProjectDashboardCharacter activeTask={activeTask} project={project} className="h-[54dvh] w-[min(44vw,77dvh)]"/>

                <h2 className="text-center text-[clamp(1.75rem,3.33vw,4rem)] leading-tight font-normal text-white">
                    {characterName} ー <span className="font-black text-teal">{givenName}</span>
                </h2>

                <div className="flex w-[min(25vw,48dvh)] items-center gap-[1vw]">
                    <span className="text-[clamp(1.1rem,1.67vw,2rem)] text-white">Lv.{level}</span>
                    <div role="progressbar" aria-label="経験値" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round( xpProgress * 100 )} className="h-[clamp(.75rem,1.7dvh,1.125rem)] flex-1 overflow-hidden rounded-full bg-white">
                        <div className="h-full rounded-full bg-teal" style={{ width: `${Math.round( xpProgress * 100 )}%` }}/>
                    </div>
                </div>

                <div className="flex w-[min(34vw,64dvh)] items-center gap-[1vw]">

                    { streak && <DashboardFlameBadge streak={streak} dailyStreak={dailyStreak}/> }

                    { blocked
                        ? <span aria-disabled title="作業中のタスクまたは未提出のレポートがあります" className={cn( BUTTON, "flex-[333] cursor-not-allowed opacity-50" )}> タスクを選ぶ </span>
                        : <Link href={`${base}/tree?isInitialEditMode=false`} className={cn( BUTTON, "flex-[333]" )}> タスクを選ぶ </Link> }

                    <Link href={`${base}/character`} className={cn( BUTTON, "flex-[204]" )}> 育成 </Link>

                </div>

            </section>

        </ProjectScene>

    );

}
