"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useSetAtom } from "jotai";
import { LogOut, X } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { assistantDrawerOpenAtom } from "@/components/assistant/assistant-drawer";
import { confirmDiscard } from "@/components/miscellaneous/confirm-dialog";
import { confirmLeave, useHasUnsavedChanges } from "@/hooks/use-has-unsaved-changes";
import type { ProfileSummary } from "@/lib/account/types";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "../ui/sheet";
import { Spinner } from "../ui/spinner";

const ITEMS = [
    { href: "/account", label: "アカウント" },
    { href: "/dashboard", label: "プロジェクト" },
    { href: "/calendar", label: "カレンダー" },
] as const;

/** First letter for the avatar fallback. */
export function initialOf( name: string | null | undefined ): string {

    return ( name?.trim()[ 0 ] ?? "?" ).toUpperCase();

}

/** Top-right hamburger + right drawer (Figma `Navigation / MainDrawer`): アカウント / プロジェクト / カレンダー, ログアウト. */
export default function AppMenu( { profile, className }: { profile: ProfileSummary; className?: string } ) {

    const pathname = usePathname();
    const router = useRouter();
    const projectId = pathname.match( /^\/project\/([^/]+)\// )?.[ 1 ] ?? null;
    const hasUnsavedChanges = useHasUnsavedChanges( projectId === "new" ? null : projectId );

    const [ open, setOpen ] = useState( false );
    const [ loggingOut, startLogout ] = useTransition();
    const closeAssistant = useSetAtom( assistantDrawerOpenAtom );

    function onOpenChange( next: boolean ) {

        if( next ) closeAssistant( false );
        setOpen( next );

    }

    async function onLogout() {

        if( hasUnsavedChanges && !( await confirmDiscard() ) ) return;
        startLogout( async () => { await logout(); } );

    }

    return (

        <>
            <button
                type="button"
                aria-label="メニューを開く"
                onClick={() => onOpenChange( true )}
                className={cn( "fixed right-[clamp(1rem,3vw,3.5rem)] top-[clamp(1rem,2.6vw,3rem)] z-40 flex h-[clamp(1.3rem,1.78vw,2.125rem)] w-[clamp(1.75rem,2.4vw,2.875rem)] cursor-pointer flex-col justify-between rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50", className )}
            >
                <span className="h-[18%] rounded-full bg-white"/>
                <span className="h-[18%] rounded-full bg-white"/>
                <span className="h-[18%] rounded-full bg-white"/>
            </button>

            <Sheet open={open} onOpenChange={onOpenChange}>
                <SheetContent side="right" showCloseButton={false} className="w-full gap-7 border-line px-10 pt-12 pb-10 sm:max-w-[clamp(20rem,24.2vw,29.0625rem)]">

                    <div className="flex items-center justify-between">
                        <SheetTitle className="text-2xl font-semibold">メニュー</SheetTitle>
                        <SheetClose aria-label="閉じる" className="flex size-9 cursor-pointer items-center justify-center rounded-lg outline-none transition-colors hover:bg-selected focus-visible:ring-3 focus-visible:ring-ring/50">
                            <X className="size-[22px]"/>
                        </SheetClose>
                    </div>

                    <div className="flex items-center gap-3 px-4">
                        <Avatar size="lg">
                            { profile.avatarUrl && <AvatarImage src={profile.avatarUrl} alt="" referrerPolicy="no-referrer"/> }
                            <AvatarFallback> { initialOf( profile.username ?? profile.email ) } </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                            <p className="truncate font-medium"> { profile.username ?? "メニュー" } </p>
                            <SheetDescription className="truncate"> { profile.email } </SheetDescription>
                        </div>
                    </div>

                    <nav className="flex-1">
                        <ul className="flex flex-col gap-2">
                            { ITEMS.map( item => {

                                const active = pathname === item.href || pathname.startsWith( item.href + "/" );
                                return (
                                    <li key={item.href}>
                                        <Link
                                            href={item.href}
                                            aria-current={active ? "page" : undefined}
                                            className={cn( "flex items-center rounded-[10px] px-4 py-3.5 text-[22px] font-medium outline-none transition-colors hover:bg-selected focus-visible:ring-3 focus-visible:ring-ring/50", active && "bg-selected" )}
                                            onNavigate={e => { if( confirmLeave( hasUnsavedChanges, e, () => { setOpen( false ); router.push( item.href ); } ) ) setOpen( false ); }}
                                        >
                                            {item.label}
                                        </Link>
                                    </li>
                                );

                            } ) }
                        </ul>
                    </nav>

                    <button
                        type="button"
                        onClick={onLogout}
                        disabled={loggingOut}
                        className="flex cursor-pointer items-center gap-3 rounded-[10px] px-4 py-3.5 text-[22px] font-medium text-white/85 outline-none transition-colors hover:bg-selected hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                    >
                        { loggingOut ? <Spinner className="size-5"/> : <LogOut className="size-5"/> }
                        ログアウト
                    </button>

                </SheetContent>
            </Sheet>
        </>

    );

}
