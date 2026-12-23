"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { atom, useAtomValue, useSetAtom } from "jotai";
import { LogOut } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { assistantDrawerOpenAtom } from "@/components/assistant/assistant-drawer";
import { confirmDiscard } from "@/components/miscellaneous/confirm-dialog";
import { confirmLeave, useHasUnsavedChanges } from "@/hooks/use-has-unsaved-changes";
import type { ProfileSummary } from "@/lib/account/types";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { comingSoon, DRAWER_ITEMS } from "./drawer-items";
import MainDrawer, { type DrawerItem } from "./main-drawer";

/** A page that shows its own right sheet (the calendar's day sheet) hides the hamburger while it is open. */
export const appMenuHiddenAtom = atom( false );

/** First letter for the avatar fallback. */
export function initialOf( name: string | null | undefined ): string {

    return ( name?.trim()[ 0 ] ?? "?" ).toUpperCase();

}

/** Top-right hamburger + right drawer (Figma `Panel / MainDrawer`): アカウント / プロジェクト / カレンダー, profile and ログアウト at the bottom. */
export default function AppMenu( { profile, className }: { profile: ProfileSummary; className?: string } ) {

    const pathname = usePathname();
    const router = useRouter();
    const projectId = pathname.match( /^\/project\/([^/]+)\// )?.[ 1 ] ?? null;
    const hasUnsavedChanges = useHasUnsavedChanges( projectId === "new" ? null : projectId );

    const [ open, setOpen ] = useState( false );
    const [ loggingOut, startLogout ] = useTransition();
    const closeAssistant = useSetAtom( assistantDrawerOpenAtom );
    const hidden = useAtomValue( appMenuHiddenAtom );
    const routeHidden = /\/(roadmap\/review|spontaneous)$/.test( pathname );

    function onOpenChange( next: boolean ) {

        if( next ) closeAssistant( false );
        setOpen( next );

    }

    async function onLogout() {

        if( hasUnsavedChanges && !( await confirmDiscard() ) ) return;
        startLogout( async () => { await logout(); } );

    }

    const items: DrawerItem[] = DRAWER_ITEMS.map( ( { href, soon, ...item } ) => {

        if( !href ) return { ...item, onClick: soon ? comingSoon : undefined };

        return {
            ...item,
            href,
            active: pathname === href || pathname.startsWith( href + "/" ),
            onNavigate: ( e: { preventDefault(): void } ) => confirmLeave( hasUnsavedChanges, e, () => { setOpen( false ); router.push( href ); } ),
        };

    } );

    return (

        <>
            <button
                type="button"
                aria-label="メニューを開く"
                onClick={() => onOpenChange( true )}
                className={cn( "fixed right-[clamp(1rem,3vw,3.5rem)] top-[clamp(1rem,2.6vw,3rem)] z-40 flex h-[clamp(1.3rem,1.78vw,2.125rem)] w-[clamp(1.75rem,2.4vw,2.875rem)] cursor-pointer flex-col justify-between rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50", className, ( hidden || routeHidden ) && "hidden" )}
            >
                <span className="h-[18%] rounded-full bg-white"/>
                <span className="h-[18%] rounded-full bg-white"/>
                <span className="h-[18%] rounded-full bg-white"/>
            </button>

            <MainDrawer
                open={open}
                onOpenChange={onOpenChange}
                items={items}
                footer={
                    <>
                        <div className="flex items-center justify-end gap-3">
                            <div className="min-w-0 text-right">
                                <p className="truncate font-medium"> { profile.username ?? "メニュー" } </p>
                                <p className="truncate text-sm text-white/70"> {profile.email} </p>
                            </div>
                            <Avatar size="lg">
                                { profile.avatarUrl && <AvatarImage src={profile.avatarUrl} alt="" referrerPolicy="no-referrer"/> }
                                <AvatarFallback> { initialOf( profile.username ?? profile.email ) } </AvatarFallback>
                            </Avatar>
                        </div>
                        <button
                            type="button"
                            onClick={onLogout}
                            disabled={loggingOut}
                            className="flex cursor-pointer items-center justify-end gap-2 rounded-lg py-1 text-right text-[clamp(1rem,1.04vw,1.25rem)] text-white/80 outline-none transition-colors hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                        >
                            ログアウト
                            <LogOut aria-hidden className="size-[clamp(1.125rem,1.1vw,1.375rem)]" strokeWidth={1.5}/>
                        </button>
                    </>
                }
            />
        </>

    );

}
