"use client"

import { useSetAtom } from "jotai/react"
import { CalendarDays, Plus } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { currentMaterialTabAtom, openedMaterialTabsAtom } from "../material/material-tabs"
import { assistantHistoryAtom } from "@/providers/chat-provider"
import RiveCharacter, { type RiveCharacterHandle } from "../rive/rive-character"
import { characterThumbnail } from "@/lib/character/level"
import type { ProjectListStats } from "@/lib/projects/list-summary"
import { projectColorHex } from "@/lib/projects/colors"
import { stripTrailingPeriods } from "@/lib/text/trailing-period"
import { cn } from "@/lib/utils"
import ProjectStatusBadge from "./project-status-badge"
import DashboardProjectSummary from "./dashboard-project-summary"

interface Props {

    projects: Project[]
    stats: Record<string, ProjectListStats>

}

/** Card size of the Figma list (384×163 at 1920); the selected one is wider (423). */
const CARD = "h-[clamp(7rem,8.5vw,10.2rem)] shrink-0"

/**
 * Figma `Page / Global / ProjectList`: the project list on the left (title and 新規プロジェクト pinned, the cards scroll),
 * the selected project's summary on the right and its Rive character in the middle.
 */
const DashboardProjectList = ( { projects, stats }: Props ) => {

    // Reset Material Tabs
    const setMaterialOpenedTabs = useSetAtom( openedMaterialTabsAtom );
    const setMaterialCurrentTab = useSetAtom( currentMaterialTabAtom );

    // Reset Chat
    const setAssistantHistory = useSetAtom( assistantHistoryAtom );

    useEffect( () => {

        setMaterialCurrentTab( "list" )
        setMaterialOpenedTabs([])
        setAssistantHistory(undefined);

    }, [projects])

    // running projects first, finished / archived ones after them (each group keeps the last-opened order)
    const ordered = useMemo( () => [
        ...projects.filter( p => p.status === "active" || p.status === "paused" ),
        ...projects.filter( p => p.status === "completed" || p.status === "archived" ),
    ], [ projects ] );

    const [ selectedId, setSelectedId ] = useState<string | null>( ordered[ 0 ]?.id ?? null );
    const selected = ordered.find( p => p.id === selectedId ) ?? ordered[ 0 ] ?? null;

    const riveRef = useRef<RiveCharacterHandle>( null );
    const cardRefs = useRef<Map<string, HTMLButtonElement>>( new Map() );
    const listRef = useRef<HTMLUListElement>( null );

    // keep the selected card in view by scrolling the list only (scrollIntoView also moves the page, which made everything jump)
    useEffect( () => {

        const list = listRef.current;
        const card = selected ? cardRefs.current.get( selected.id )?.parentElement : null;
        if( !list || !card ) return;

        const top = card.offsetTop - list.offsetTop;
        if( top < list.scrollTop ) list.scrollTo( { top, behavior: "smooth" } );
        else if( top + card.offsetHeight > list.scrollTop + list.clientHeight ) list.scrollTo( { top: top + card.offsetHeight - list.clientHeight, behavior: "smooth" } );

    }, [ selected?.id ] );

    return (

        <div className="relative flex min-h-0 flex-1 flex-col gap-6 lg:block">

            {/* centre: the selected character (decoration behind the text on narrow screens) */}
            { selected && (
                <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-center opacity-30 lg:right-[31.5%] lg:left-[26%] lg:-bottom-[2vh] lg:opacity-100">
                    <RiveCharacter
                        key={selected.id}
                        ref={riveRef}
                        character={selected.activeCharacter.characters}
                        level={Number( selected.activeCharacter.level ) || 1}
                        className="size-[min(88dvh,44vw)] max-lg:size-[min(70vw,50dvh)]"
                    />
                </div>
            ) }

            {/* left: title, scrolling cards, pinned new-project tile */}
            <section aria-label="プロジェクト一覧" className="relative z-10 flex min-h-0 flex-col max-lg:max-h-[60dvh] lg:absolute lg:inset-y-0 lg:left-0 lg:w-[max(17rem,22vw)]">

                <div className="flex items-center gap-3 pb-[clamp(0.75rem,1.5vh,1.25rem)]">
                    <h1 className="text-[clamp(1.5rem,1.875vw,2.25rem)] leading-normal font-semibold text-white"> プロジェクト </h1>
                    <Link href="/calendar" aria-label="カレンダー" title="カレンダー" className="flex size-9 items-center justify-center rounded-full text-white/80 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50">
                        <CalendarDays className="size-5" strokeWidth={1.75}/>
                    </Link>
                </div>

                <ul ref={listRef} className="relative flex min-h-0 flex-1 flex-col gap-[clamp(0.75rem,1.04vw,1.25rem)] overflow-y-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                    { ordered.length === 0 && <li className="text-sm text-white/60"> まだプロジェクトがありません </li> }

                    { ordered.map( project => {

                        const isSelected = project.id === selected?.id;
                        const colorHex = projectColorHex( project.color );

                        return (
                            <li key={project.id} className={cn( "shrink-0 transition-[width] duration-200 ease-out", isSelected ? "w-full" : "w-[91%]" )}>
                                <button
                                    type="button"
                                    ref={node => { if( node ) cardRefs.current.set( project.id, node ); else cardRefs.current.delete( project.id ) }}
                                    onClick={() => setSelectedId( project.id )}
                                    aria-pressed={isSelected}
                                    className={cn(
                                        CARD,
                                        "relative flex w-full cursor-pointer items-center gap-[clamp(0.75rem,1.3vw,1.5rem)] px-[clamp(0.75rem,1.45vw,1.75rem)] text-left text-white outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/60",
                                        isSelected ? "border border-teal bg-field/90" : "bg-field/27 hover:bg-field/40",
                                    )}
                                >
                                    <span className="relative aspect-[115/108] h-[66%] shrink-0 overflow-hidden bg-selected">
                                        <Image fill sizes="8vw" loading="eager" className="object-cover" src={characterThumbnail( project.activeCharacter.characters )} alt=""/>
                                    </span>
                                    <span className="flex min-w-0 flex-1 flex-col gap-1 text-[clamp(1rem,1.25vw,1.5rem)] leading-snug font-medium">
                                        <span className="line-clamp-2 break-words">
                                            <span aria-hidden className="mr-1.5 inline-block size-2.5 rounded-full align-middle" style={{ backgroundColor: colorHex }}/>
                                            {stripTrailingPeriods( project.name )}
                                        </span>
                                        <span className="truncate">{project.activeCharacter.given_name}</span>
                                    </span>
                                    <ProjectStatusBadge status={project.status} className="absolute right-[clamp(0.5rem,1vw,1.25rem)] bottom-[clamp(0.5rem,0.9vw,1rem)]"/>
                                </button>
                            </li>
                        );

                    } ) }

                </ul>

                <Link
                    href="/project/new/goal"
                    className={cn( CARD, "mt-[clamp(0.75rem,1.04vw,1.25rem)] block w-[91%] bg-field/27 p-[clamp(0.5rem,1vw,1.2rem)] text-white/32 outline-none transition-colors hover:bg-field/40 focus-visible:ring-3 focus-visible:ring-ring/60" )}
                >
                    <span className="flex size-full items-center justify-center gap-[clamp(0.5rem,1vw,1.25rem)] border-2 border-white/19 text-[clamp(1rem,1.25vw,1.5rem)] font-semibold">
                        <Plus aria-hidden className="size-[clamp(2.25rem,4vw,5rem)]" strokeWidth={1}/>
                        新規プロジェクト
                    </span>
                </Link>

            </section>

            {/* right: summary of the selected project */}
            { selected && <DashboardProjectSummary project={selected} stats={stats[ selected.id ]}/> }

        </div>

    )

}

export default DashboardProjectList
