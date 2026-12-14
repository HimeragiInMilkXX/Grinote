"use client";

import { House, Network, RadioTower, Cat, FolderBookmark, Settings, BookOpenText, CalendarDays, Route } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { useAtomValue } from "jotai/react";
import { inventoryVersionAtom } from "@/atoms/inventory_atoms";
import { getNavStatus } from "@/lib/navigation/actions";
import { confirmLeave, useHasUnsavedChanges } from "@/hooks/use-has-unsaved-changes";

type Props = {

    projectId: string;
    roadmapNotice?: boolean;

}

const ProjectNavigation = ( { projectId, roadmapNotice }: Props ) => {

    const pathname = usePathname();

    const navItems = [
        {
            href: `/project/${projectId}/dashboard`,
            icon: House,
            label: "ダッシュボード",
        },
        {
            href: `/project/${projectId}/roadmap`,
            icon: Route,
            label: "ロードマップ",
        },
        {
            href: `/project/${projectId}/tree`,
            icon: Network,
            label: "目標ツリー",
        },
        {
            href: `/project/${projectId}/schedule`,
            icon: CalendarDays,
            label: "スケジュール",
        },
        {
            href: `/project/${projectId}/onair`,
            icon: RadioTower,
            label: "ライブタスク",
        },
        {
            href: `/project/${projectId}/journey`,
            icon: BookOpenText,
            label: "ジャーニー",
        },
        {
            href: `/project/${projectId}/materials`,
            icon: FolderBookmark,
            label: "マテリアル",
        },
        {
            href: `/project/${projectId}/character`,
            icon: Cat,
            label: "キャラクター"
        },
        {
            href: `/project/${projectId}/settings`,
            icon: Settings,
            label: "設定"
        }
    ];

    // open task (a finished task with a pending report counts: on-air leads to the report)
    // and unclaimed mailbox rewards, in one server round trip
    const inventoryVersion = useAtomValue( inventoryVersionAtom );
    const [ hasActiveTask, setHasActiveTask ] = useState( false );
    const [ unclaimed, setUnclaimed ] = useState( 0 );

    useEffect( () => {

        let cancelled = false;

        getNavStatus( projectId ).then( status => {

            if( cancelled ) return;
            setHasActiveTask( status.hasOpenTask );
            setUnclaimed( status.unclaimed );

        } );

        return () => { cancelled = true; };

    }, [projectId, pathname, inventoryVersion])

    // unsaved tree (this project), memo or settings edits
    const hasUnsavedChanges = useHasUnsavedChanges( projectId );

    return (
        <nav className="absolute top-1/2 -translate-y-1/2 left-4 lg:left-16 z-10">

            <ul className="list-none flex flex-col gap-8 bg-gray-200/50 p-6 py-8 rounded-full">

                {

                    navItems.map( item => {

                        const Icon = item.icon;
                        const isActive = pathname === item.href || (item.icon === Route && pathname.startsWith(item.href + "/"));
                        const isOnAirPage = item.href === `/project/${projectId}/onair`
                        const isCharacterPage = item.href === `/project/${projectId}/character`

                        return (

                            <li key={item.label} className={`nav-item relative ${ !isActive && 'after:hidden' }`}>

                                <Tooltip key="right">

                                    <TooltipTrigger render={

                                        <div>

                                            <Link href={item.href} className="relative block" aria-current={isActive ? "page" : undefined}

                                                onNavigate={e => confirmLeave( hasUnsavedChanges, e )}

                                            ><Icon size={30} aria-label={item.label}/><NavLinkPending/></Link>

                                            {item.icon === Route && roadmapNotice && <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-red-600" aria-label="ロードマップにお知らせがあります"/>}

                                            { isOnAirPage && ( hasActiveTask && (

                                                <div className="absolute -top-0.5 -right-0.5 rounded-full w-2 aspect-square bg-red-600"></div>

                                            ) ) }

                                            { isCharacterPage && unclaimed > 0 && (

                                                <div className="absolute -top-0.5 -right-0.5 rounded-full w-2 aspect-square bg-red-600" aria-label={`未受け取りの報酬 ${unclaimed}件`}></div>

                                            ) }

                                        </div>

                                    }/>

                                    <TooltipContent side="right" sideOffset={10}>
                                        <p>{item.label}{ isCharacterPage && unclaimed > 0 ? `（未受け取りの報酬 ${unclaimed}）` : "" }</p>
                                    </TooltipContent>

                                </Tooltip>

                            </li>

                        )

                    })

                }

            </ul>

        </nav>
    )

}

/** Spinner over the clicked icon while the next page loads (slow networks). */
const NavLinkPending = () => {

    const { pending } = useLinkStatus();

    return pending ? (
        <span className="pointer-events-none absolute inset-0 -m-1.5 flex items-center justify-center" aria-hidden>
            <span className="size-full animate-spin rounded-full border-2 border-gray-400/60 border-t-transparent"/>
        </span>
    ) : null;

}

export default ProjectNavigation
