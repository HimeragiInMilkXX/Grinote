"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { useAtomValue } from "jotai/react";
import { inventoryVersionAtom } from "@/atoms/inventory_atoms";
import { projectNavHiddenAtom } from "@/atoms/navigation_atoms";
import { getNavStatus } from "@/lib/navigation/actions";
import { confirmLeave, useHasUnsavedChanges } from "@/hooks/use-has-unsaved-changes";
import { cn } from "@/lib/utils";

type Props = {

    projectId: string;
    roadmapNotice?: boolean;

}

const COLLAPSED_KEY = "grinote:nav-collapsed";

/** Figma icon export; `w` / `h` are its intrinsic size at the 71px nav item. */
type NavIconSpec = { src: string; w: number; h: number };

const ICONS = {
    logo: { src: "/shell/nav/logo.svg", w: 71, h: 71 },
    dashboard: { src: "/shell/nav/dashboard.svg", w: 38.1, h: 40.0509 },
    schedule: { src: "/shell/nav/schedule.svg", w: 38.1, h: 42 },
    roadmap: { src: "/shell/nav/roadmap.svg", w: 39.9, h: 44 },
    files: { src: "/shell/nav/files.svg", w: 34.2, h: 42 },
    character: { src: "/shell/nav/character.svg", w: 38.1201, h: 38.4576 },
    settings: { src: "/shell/nav/settings.svg", w: 37.9298, h: 41.9301 },
    tree: { src: "/shell/nav/task-tree.svg", w: 41.9999, h: 42 },
    onAir: { src: "/shell/nav/on-air.svg", w: 41.9017, h: 42.0004 },
    chevron: { src: "/shell/nav/expand-chevron.svg", w: 18, h: 10 },
    journey: { src: "/shell/nav/journey.svg", w: 39.6663, h: 36 },
    materials: { src: "/shell/nav/materials.svg", w: 40, h: 34 },
} satisfies Record<string, NavIconSpec>;

/** Length in Figma px (1920 design) scaled with the nav item (71px in Figma). */
const u = ( px: number ) => `calc(var(--nav-item) * ${px / 71})`;

const NavIcon = ( { icon, className }: { icon: NavIconSpec; className?: string } ) => (

    // eslint-disable-next-line @next/next/no-img-element
    <img src={icon.src} alt="" aria-hidden width={icon.w} height={icon.h} style={{ width: u( icon.w ), height: u( icon.h ) }} className={cn( "max-w-none select-none", className )}/>

)

/** Figma `Navigation / ProjectSidebar`: a primary pill (dashboard … settings) and a session pill (tree, on air, collapse). */
const ProjectNavigation = ( { projectId, roadmapNotice }: Props ) => {

    const pathname = usePathname();
    const router = useRouter();
    const base = `/project/${projectId}`;
    const navHidden = useAtomValue( projectNavHiddenAtom );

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

    // the chevron hides the primary pill (the choice is kept in this browser)
    const [ collapsed, setCollapsed ] = useState( false );
    useEffect( () => {

        try { setCollapsed( window.localStorage.getItem( COLLAPSED_KEY ) === "1" ); } catch { /* storage unavailable */ }

    }, [] );

    function toggleCollapsed() {

        const next = !collapsed;
        setCollapsed( next );
        setFilesOpen( false );
        try { window.localStorage.setItem( COLLAPSED_KEY, next ? "1" : "0" ); } catch { /* storage unavailable */ }

    }

    // Files submenu (Journey / Materials)
    const [ filesOpen, setFilesOpen ] = useState( false );
    useEffect( () => {

        if( !filesOpen ) return;
        const onKey = ( e: KeyboardEvent ) => { if( e.key === "Escape" ) setFilesOpen( false ); };
        window.addEventListener( "keydown", onKey );
        return () => window.removeEventListener( "keydown", onKey );

    }, [filesOpen] );

    // a navigation (link click, back button, redirect) always closes the submenu
    useEffect( () => setFilesOpen( false ), [pathname] );

    const isActive = ( href: string, prefix = false ) => pathname === href || ( prefix && pathname.startsWith( href + "/" ) );

    const filesItems = [
        { href: `${base}/journey`, icon: ICONS.journey, label: "ジャーニー" },
        { href: `${base}/materials`, icon: ICONS.materials, label: "マテリアル" },
    ];
    const filesActive = filesItems.some( item => isActive( item.href, true ) );

    const link = ( href: string, icon: NavIconSpec, label: string, extra?: { prefix?: boolean; dot?: string | null; tooltipSuffix?: string } ) => (

        <NavItem
            key={href}
            href={href}
            icon={icon}
            label={label}
            active={isActive( href, extra?.prefix )}
            dotLabel={extra?.dot ?? null}
            tooltipSuffix={extra?.tooltipSuffix}
            onNavigate={e => confirmLeave( hasUnsavedChanges, e, () => router.push( href ) )}
        />

    );

    const logoItem = (

        <li>
            <Link href={`${base}/dashboard`} aria-label="ダッシュボードへ" className="relative flex size-(--nav-item) items-center justify-center" onNavigate={e => confirmLeave( hasUnsavedChanges, e, () => router.push( `${base}/dashboard` ) )}>
                <NavIcon icon={ICONS.logo}/>
            </Link>
        </li>

    );

    const chevronItem = (

        <li>
            <button
                type="button"
                aria-label={collapsed ? "ナビゲーションを展開" : "ナビゲーションを折りたたむ"}
                aria-expanded={!collapsed}
                onClick={toggleCollapsed}
                className="flex h-[calc(var(--nav-item)*0.4)] w-[calc(var(--nav-item)*0.45)] cursor-pointer items-center justify-center rounded-full opacity-80 outline-none transition-opacity hover:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
                <NavIcon icon={ICONS.chevron} className={collapsed ? "rotate-180" : undefined}/>
            </button>
        </li>

    );

    // some pages (paused project, tree in select mode, counselling, review, spontaneous) hide the whole sidebar
    const routeHidden = /\/(roadmap-counselling|roadmap\/review|spontaneous)$/.test( pathname );
    if( navHidden || routeHidden ) return null;

    return (
        <>
            { filesOpen && <button type="button" aria-label="メニューを閉じる" className="fixed inset-0 z-40 cursor-default bg-backdrop animate-in fade-in-0 duration-150" onClick={() => setFilesOpen( false )}/> }

            <nav
                aria-label="プロジェクトのナビゲーション"
                className={cn( "pointer-events-none absolute inset-y-0 z-10 flex items-center", filesOpen && "z-50" )}
                style={{ left: "var(--nav-left)" }}
            >

                <div className="pointer-events-auto flex flex-col items-center" style={{ height: u( 998 ) }}>

                    { collapsed && (

                        // only the logo stays, at the same spot as in the expanded bar; the chevron brings the bar back
                        <ul className="relative flex w-(--nav-pill) list-none flex-col items-center rounded-full bg-panel pt-[calc(var(--nav-item)*0.52)] pb-[calc(var(--nav-item)*0.14)]">
                            {logoItem}
                            <li className="h-[calc(var(--nav-item)*0.25)]" aria-hidden/>
                            {chevronItem}
                        </ul>

                    ) }

                    { !collapsed && (

                        <ul className="relative z-10 -mb-[calc(var(--nav-item)*0.18)] flex w-(--nav-pill) list-none flex-col items-center gap-[calc(var(--nav-item)*0.45)] rounded-full bg-panel pt-[calc(var(--nav-item)*0.52)] pb-[calc(var(--nav-item)*0.34)]">

                            {logoItem}

                            { link( `${base}/dashboard`, ICONS.dashboard, "ダッシュボード" ) }
                            { link( `${base}/schedule`, ICONS.schedule, "スケジュール" ) }
                            { link( `${base}/roadmap`, ICONS.roadmap, "ロードマップ", { prefix: true, dot: roadmapNotice ? "ロードマップにお知らせがあります" : null } ) }

                            <li className="relative">

                                <button
                                    type="button"
                                    aria-label="ファイル"
                                    aria-haspopup="menu"
                                    aria-expanded={filesOpen}
                                    onClick={() => setFilesOpen( v => !v )}
                                    className={cn( "relative flex size-(--nav-item) cursor-pointer items-center justify-center rounded-full outline-none transition-colors hover:bg-selected/60 focus-visible:ring-3 focus-visible:ring-ring/50", ( filesActive || filesOpen ) && "bg-selected hover:bg-selected" )}
                                >
                                    <NavIcon icon={ICONS.files}/>
                                </button>

                                { filesOpen && (

                                    <div role="menu" aria-label="ファイル" className="absolute top-0 left-0 z-50 animate-in fade-in-0 duration-150">

                                        {/* Figma connectors from the Files button to each pill: same wrapper / rotation / flip as the design */}
                                        <Connector src="/shell/nav/connector-to-journey.svg" box={{ left: 70.3, top: -6, w: 45, h: 44.419 }} inner={{ w: 44.306, h: 43.715 }} inset={{ v: 2.44, h: 2.38 }} transform="rotate(0.92deg)"/>
                                        <Connector src="/shell/nav/connector-to-materials.svg" box={{ left: 65, top: 38.04, w: 56.585, h: 51 }} inner={{ w: 51.646, h: 45.273 }} inset={{ v: 2.49, h: 1.91 }} transform="rotate(6.71deg) scaleY(-1)"/>

                                        <ul className="absolute flex list-none flex-col" style={{ left: u( 114 ), top: u( -43 ), gap: u( 18 ) }}>
                                            { filesItems.map( item => {

                                                const active = isActive( item.href, true );
                                                return (
                                                    <li key={item.href}>
                                                        <Link
                                                            href={item.href}
                                                            role="menuitem"
                                                            aria-current={active ? "page" : undefined}
                                                            className={cn( "relative flex w-max items-center rounded-full bg-panel font-medium text-white outline-none transition-colors hover:bg-selected focus-visible:ring-3 focus-visible:ring-ring/50", active && "bg-selected" )}
                                                            style={{ height: u( 75 ), minWidth: u( 248 ), gap: u( 23 ), paddingInline: u( 32 ), fontSize: u( 24 ) }}
                                                            onNavigate={e => { if( confirmLeave( hasUnsavedChanges, e, () => router.push( item.href ) ) ) setFilesOpen( false ); }}
                                                        >
                                                            <NavIcon icon={item.icon}/>
                                                            <span>{item.label}</span>
                                                            <NavLinkPending/>
                                                        </Link>
                                                    </li>
                                                );

                                            } ) }
                                        </ul>

                                    </div>

                                ) }

                            </li>

                            { link( `${base}/character`, ICONS.character, "キャラクター", {
                                dot: unclaimed > 0 ? `未受け取りの報酬 ${unclaimed}件` : null,
                                tooltipSuffix: unclaimed > 0 ? `（未受け取りの報酬 ${unclaimed}）` : undefined,
                            } ) }
                            { link( `${base}/settings`, ICONS.settings, "設定" ) }

                        </ul>

                    ) }

                    { !collapsed && (

                        <ul className="relative flex w-(--nav-pill) list-none flex-col items-center rounded-full bg-panel pt-[calc(var(--nav-item)*0.49)] pb-[calc(var(--nav-item)*0.14)]">

                            { link( `${base}/tree`, ICONS.tree, "目標ツリー" ) }

                            <li className="h-[calc(var(--nav-item)*0.38)]" aria-hidden/>

                            { link( `${base}/onair`, ICONS.onAir, "ライブタスク", { dot: hasActiveTask ? "進行中のタスクがあります" : null } ) }

                            <li className="h-[calc(var(--nav-item)*0.25)]" aria-hidden/>

                            {chevronItem}

                        </ul>

                    ) }

                </div>

            </nav>
        </>
    )

}

type NavItemProps = {

    href: string;
    icon: NavIconSpec;
    label: string;
    active: boolean;
    /** Accessible name of the red notice dot; none = no dot. */
    dotLabel: string | null;
    tooltipSuffix?: string;
    onNavigate: ( e: { preventDefault(): void } ) => void;

}

const NavItem = ( { href, icon, label, active, dotLabel, tooltipSuffix, onNavigate }: NavItemProps ) => (

    <li className="relative">

        <Tooltip>

            <TooltipTrigger render={

                <div>

                    <Link
                        href={href}
                        aria-label={label}
                        aria-current={active ? "page" : undefined}
                        onNavigate={onNavigate}
                        className={cn( "relative flex size-(--nav-item) items-center justify-center rounded-full outline-none transition-colors hover:bg-selected/60 focus-visible:ring-3 focus-visible:ring-ring/50", active && "bg-selected hover:bg-selected" )}
                    >
                        <NavIcon icon={icon}/>
                        <NavLinkPending/>
                    </Link>

                    { dotLabel && <SidebarNoticeDot label={dotLabel}/> }

                </div>

            }/>

            <TooltipContent side="right" sideOffset={10}>
                <p>{label}{tooltipSuffix ?? ""}</p>
            </TooltipContent>

        </Tooltip>

    </li>

)

type ConnectorProps = {

    src: string;
    /** Wrapper box in Figma px, relative to the Files button. */
    box: { left: number; top: number; w: number; h: number };
    /** The rotated / flipped inner box in Figma px. */
    inner: { w: number; h: number };
    /** How far the exported line overflows the inner box, in % of it. */
    inset: { v: number; h: number };
    transform: string;

}

const Connector = ( { src, box, inner, inset, transform }: ConnectorProps ) => (

    <div aria-hidden className="absolute flex items-center justify-center" style={{ left: u( box.left ), top: u( box.top ), width: u( box.w ), height: u( box.h ) }}>
        <div className="relative flex-none" style={{ width: u( inner.w ), height: u( inner.h ), transform }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="absolute max-w-none" style={{ left: `-${inset.h}%`, top: `-${inset.v}%`, width: `${100 + inset.h * 2}%`, height: `${100 + inset.v * 2}%` }}/>
        </div>
    </div>

)

/** Figma `Badge / SidebarNoticeDot`: red dot with a pill-coloured ring. */
const SidebarNoticeDot = ( { label }: { label: string } ) => (

    <span role="img" aria-label={label} className="pointer-events-none absolute top-0 right-0 size-3 rounded-full border-2 border-panel bg-destructive"/>

)

/** Spinner over the clicked icon while the next page loads (slow networks). */
const NavLinkPending = () => {

    const { pending } = useLinkStatus();

    return pending ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
            <span className="size-full animate-spin rounded-full border-2 border-white/40 border-t-transparent"/>
        </span>
    ) : null;

}

export default ProjectNavigation
