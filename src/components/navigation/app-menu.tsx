"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { useSetAtom } from "jotai";
import { CalendarDays, FolderKanban, LogOut, Menu, UserRound } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { assistantDrawerOpenAtom } from "@/components/assistant/assistant-drawer";
import { confirmLeave, useHasUnsavedChanges } from "@/hooks/use-has-unsaved-changes";
import type { ProfileSummary } from "@/lib/account/types";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Button } from "../ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "../ui/sheet";
import { Spinner } from "../ui/spinner";

const ITEMS = [
    { href: "/account", label: "アカウント", icon: UserRound },
    { href: "/dashboard", label: "プロジェクト", icon: FolderKanban },
    { href: "/calendar", label: "カレンダー", icon: CalendarDays },
] as const;

/** First letter for the avatar fallback. */
export function initialOf( name: string | null | undefined ): string {

    return ( name?.trim()[ 0 ] ?? "?" ).toUpperCase();

}

/** Top-right menu button + right drawer (アカウント / プロジェクト / カレンダー, ログアウト). */
export default function AppMenu( { profile, className }: { profile: ProfileSummary; className?: string } ) {

    const pathname = usePathname();
    const projectId = pathname.match( /^\/project\/([^/]+)\// )?.[ 1 ] ?? null;
    const hasUnsavedChanges = useHasUnsavedChanges( projectId === "new" ? null : projectId );

    const [ open, setOpen ] = useState( false );
    const [ loggingOut, startLogout ] = useTransition();
    const closeAssistant = useSetAtom( assistantDrawerOpenAtom );

    function onOpenChange( next: boolean ) {

        if( next ) closeAssistant( false );
        setOpen( next );

    }

    function onLogout() {

        if( hasUnsavedChanges && !window.confirm( "保存されていない変更を破棄しますか？" ) ) return;
        startLogout( async () => { await logout(); } );

    }

    return (

        <>
            <Button
                variant="outline"
                size="icon-lg"
                className={cn( "fixed right-4 top-4 z-40 rounded-full bg-background/80 shadow-sm backdrop-blur md:right-6 md:top-6", className )}
                aria-label="メニューを開く"
                onClick={() => onOpenChange( true )}
            >
                <Menu/>
            </Button>

            <Sheet open={open} onOpenChange={onOpenChange}>
                <SheetContent side="right" className="w-72 sm:max-w-72">

                    <SheetHeader className="border-b">
                        <div className="flex items-center gap-3">
                            <Avatar size="lg">
                                { profile.avatarUrl && <AvatarImage src={profile.avatarUrl} alt="" referrerPolicy="no-referrer"/> }
                                <AvatarFallback> { initialOf( profile.username ?? profile.email ) } </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                                <SheetTitle className="truncate"> { profile.username ?? "メニュー" } </SheetTitle>
                                <SheetDescription className="truncate"> { profile.email } </SheetDescription>
                            </div>
                        </div>
                    </SheetHeader>

                    <nav className="px-3">
                        <ul className="flex flex-col gap-1">
                            { ITEMS.map( item => {

                                const Icon = item.icon;
                                const active = pathname === item.href || pathname.startsWith( item.href + "/" );
                                return (
                                    <li key={item.href}>
                                        <Link
                                            href={item.href}
                                            aria-current={active ? "page" : undefined}
                                            className={cn( "flex items-center gap-3 rounded-xl px-3 py-2.5 text-base transition-colors hover:bg-muted", active && "bg-muted font-medium" )}
                                            onNavigate={e => { if( confirmLeave( hasUnsavedChanges, e ) ) setOpen( false ); }}
                                        >
                                            <Icon className="size-5"/>
                                            {item.label}
                                        </Link>
                                    </li>
                                );

                            } ) }
                        </ul>
                    </nav>

                    <SheetFooter className="border-t">
                        <Button variant="ghost" className="justify-start" onClick={onLogout} disabled={loggingOut}>
                            { loggingOut ? <Spinner/> : <LogOut/> }
                            ログアウト
                        </Button>
                    </SheetFooter>

                </SheetContent>
            </Sheet>
        </>

    );

}
