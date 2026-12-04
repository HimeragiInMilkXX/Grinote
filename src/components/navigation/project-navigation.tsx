"use client";

import { House, Network, RadioTower, Cat, FolderBookmark, Settings, BookOpenText, CalendarDays } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { treeRequiresSaveActionAtom } from "@/atoms/tree_requires_save_action_atom";
import { memoUnsavedAtom } from "@/atoms/material_atoms";
import { projectSettingsDirtyAtom } from "@/atoms/project_settings_atoms";
import { useAtomValue } from "jotai/react";
import { inventoryVersionAtom } from "@/atoms/inventory_atoms";
import { getNavStatus } from "@/lib/navigation/actions";

type Props = {

    projectId: string;

}

const ProjectNavigation = ( { projectId }: Props ) => {

    const pathname = usePathname();

    const navItems = [
        {
            href: `/project/${projectId}/dashboard`,
            icon: House,
            label: "ダッシュボード",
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

    // Check Tree Unsaved
    const unsavedChanges = useAtomValue( treeRequiresSaveActionAtom );

    // unsaved memo edits (materials page, or the material sheet on tree / on-air)
    const unsavedMemoIds = useAtomValue( memoUnsavedAtom );

    // unsaved project settings
    const unsavedSettings = useAtomValue( projectSettingsDirtyAtom );

    const hasUnsavedChanges = useMemo( () => ( unsavedChanges.projectId === projectId && unsavedChanges.requiresSave ) || unsavedMemoIds.length > 0 || unsavedSettings, [ unsavedChanges, unsavedMemoIds, unsavedSettings, projectId ] );

    return (
        <nav className="absolute top-1/2 -translate-y-1/2 left-4 lg:left-16 z-10">

            <ul className="list-none flex flex-col gap-8 bg-gray-200/50 p-6 py-8 rounded-full">

                {

                    navItems.map( item => {

                        const Icon = item.icon;
                        const isActive = pathname === item.href;
                        const isOnAirPage = item.href === `/project/${projectId}/onair`
                        const isCharacterPage = item.href === `/project/${projectId}/character`

                        return (

                            <li key={item.label} className={`nav-item relative ${ !isActive && 'after:hidden' }`}>

                                <Tooltip key="right">

                                    <TooltipTrigger render={

                                        <div>

                                            <Link href={item.href} className="relative block"

                                                onNavigate={e => {

                                                    if( hasUnsavedChanges &&
                                                        !window.confirm( "保存されていない変更を破棄しますか？") )
                                                        e.preventDefault()

                                                }}

                                            ><Icon size={30} aria-label={item.label}/><NavLinkPending/></Link>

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
