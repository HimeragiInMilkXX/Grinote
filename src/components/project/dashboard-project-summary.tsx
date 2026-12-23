import Link from "next/link"
import type { ProjectListStats } from "@/lib/projects/list-summary"
import { stripTrailingPeriods } from "@/lib/text/trailing-period"
import { cn } from "@/lib/utils"

const TILE = "flex min-h-[clamp(4.5rem,6.15vw,7.375rem)] flex-col items-center justify-center bg-field/27 text-center font-light"

function Tile( { children, className }: { children: React.ReactNode; className?: string } ) {

    return <div className={cn( TILE, className )}> {children} </div>

}

/** big number + small unit (Figma 48px / 24px) */
function Value( { value, unit }: { value: string | number; unit?: string } ) {

    return (
        <p className="leading-none">
            <span className="text-[clamp(1.75rem,2.5vw,3rem)]">{value}</span>
            { unit && <span className="text-[clamp(0.875rem,1.25vw,1.5rem)]">{unit}</span> }
        </p>
    )

}

/** Figma `Layout / SelectedProjectSummary`: name, description, character, level, 4 numbers and スタート. */
const DashboardProjectSummary = ( { project, stats }: { project: Project; stats: ProjectListStats | undefined } ) => {

    const character = project.activeCharacter
    // finished and archived projects can't be started (the card can still be selected)
    const finished = project.status === "completed" || project.status === "archived"
    const active = project.status === "active"

    const level = Number( character.level ) || 1
    const today = !active || !stats ? null : stats.today

    return (

        <section
            aria-label={`${project.name}の概要`}
            className="relative z-10 flex flex-col items-end gap-[clamp(1rem,3.9vw,4.7rem)] text-right text-white lg:absolute lg:top-[16.7%] lg:right-0 lg:bottom-0 lg:w-[max(18rem,27.3vw)] lg:justify-between"
        >

            {/* fixed height (Figma 204px): the blocks below never move when the name / description length changes */}
            <div className="flex w-full shrink-0 flex-col items-end gap-[clamp(0.375rem,0.6vw,0.75rem)] overflow-hidden lg:h-[clamp(9.5rem,11.25vw,13.5rem)]">
                <h2 className="line-clamp-2 text-[clamp(1.5rem,2.5vw,3rem)] leading-[1.2] font-semibold break-words"> {stripTrailingPeriods( project.name )} </h2>
                <p className="line-clamp-3 w-[88%] text-[clamp(0.875rem,1.25vw,1.5rem)] leading-[1.2] break-words"> {stripTrailingPeriods( project.description )} </p>
            </div>

            <div className="flex w-full flex-col items-end gap-[clamp(0.75rem,1.5vw,1.8rem)]">

                <p className="max-w-full truncate text-[clamp(1.75rem,3.33vw,4rem)] leading-normal font-bold"> {character.given_name} </p>

                <div className="flex w-[min(100%,24rem)] items-center gap-[clamp(0.5rem,1vw,1.25rem)]">
                    <span className="text-[clamp(1.125rem,1.67vw,2rem)] leading-none"> Lv.{level} </span>
                    <div role="progressbar" aria-label="経験値" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round( ( stats?.xp ?? 0 ) * 100 )} className="h-[clamp(0.875rem,1.15vw,1.375rem)] flex-1 overflow-hidden rounded-full bg-white">
                        <div className="h-full rounded-full bg-teal" style={{ width: `${Math.round( ( stats?.xp ?? 0 ) * 100 )}%` }}/>
                    </div>
                </div>

                <div className="grid w-[min(100%,24rem)] grid-cols-2 gap-[clamp(0.5rem,0.94vw,1.125rem)]">
                    <Tile> <Value value={ stats?.progress == null ? "–" : `${stats.progress}%` }/> </Tile>
                    <Tile> <Value value={ stats?.streak ?? 0 } unit="日"/> </Tile>
                    <Tile> <Value value={ stats?.tasksWorked ?? 0 } unit="タスク"/> </Tile>
                    <Tile className="gap-0.5 text-[clamp(0.875rem,1.25vw,1.5rem)]">
                        <span className="leading-tight"> 今日 </span>
                        { today === "pending" && <span className="leading-tight font-medium text-destructive"> 未完成 </span> }
                        { today === "done" && <span className="leading-tight font-medium text-teal"> 完了 </span> }
                        { today === "none" && <span className="leading-tight text-white/60"> 予定なし </span> }
                        { today === null && <span className="leading-tight text-white/60"> – </span> }
                    </Tile>
                </div>

            </div>

            { finished ? (
                <span aria-disabled="true" className="flex h-[clamp(3rem,4.3vw,5.2rem)] w-[clamp(8rem,12.6vw,15.1rem)] cursor-not-allowed items-center justify-center bg-background/80 text-[clamp(1rem,1.25vw,1.5rem)] font-medium opacity-50">
                    開く
                </span>
            ) : (
                <Link href={`/project/${project.id}/dashboard`} className="flex h-[clamp(3rem,4.3vw,5.2rem)] w-[clamp(8rem,12.6vw,15.1rem)] items-center justify-center bg-background/80 text-[clamp(1rem,1.25vw,1.5rem)] font-medium outline-none transition-colors hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/60">
                    スタート
                </Link>
            ) }

        </section>

    )

}

export default DashboardProjectSummary
