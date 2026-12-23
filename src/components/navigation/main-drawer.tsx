"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "../ui/sheet";

export type DrawerItem = {
    key: string;
    label: string;
    icon: LucideIcon;
    /** Where it goes. Without `href` and `onClick` the row is enabled but does nothing yet. */
    href?: string;
    /** Runs before navigating; return `false` to keep the drawer open (e.g. while a leave-guard dialog is showing). */
    onNavigate?: ( e: { preventDefault(): void } ) => boolean | void;
    onClick?: () => void;
    active?: boolean;
    /** Needs something the user doesn't have yet: shown at 65% and not clickable. */
    disabled?: boolean;
    busy?: boolean;
};

const ROW = "flex w-full items-center justify-end gap-[clamp(0.75rem,0.8vw,1rem)] rounded-[10px] py-1 pr-0 pl-3 text-right text-[clamp(1.375rem,1.67vw,2rem)] leading-normal outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50";

function Row( { item, close }: { item: DrawerItem; close: () => void } ) {

    const Icon = item.icon;
    const content = (
        <>
            {item.label}
            <span className="flex w-7 shrink-0 justify-center"> <Icon aria-hidden className="size-[clamp(1.25rem,1.3vw,1.5rem)]" strokeWidth={1.5}/> </span>
        </>
    );
    const tone = item.active ? "text-white" : "text-white/80";

    if( item.disabled ) return <span aria-disabled="true" className={cn( ROW, tone, "cursor-not-allowed opacity-65" )}> {content} </span>;

    if( item.href ) return (
        <Link href={item.href} aria-current={item.active ? "page" : undefined} className={cn( ROW, tone, "hover:bg-selected hover:text-white" )} onNavigate={ e => { if( item.onNavigate?.( e ) !== false ) close(); } }>
            {content}
        </Link>
    );

    return (
        <button type="button" onClick={item.onClick} disabled={item.busy} className={cn( ROW, tone, "cursor-pointer hover:bg-selected hover:text-white disabled:opacity-50" )}>
            {content}
        </button>
    );

}

type Props = {
    open: boolean;
    onOpenChange: ( open: boolean ) => void;
    items: readonly DrawerItem[];
    /** Content pinned to the bottom of the panel (profile, log out). */
    footer?: React.ReactNode;
};

/**
 * Figma `Panel / MainDrawer` of `Page / Global / ProjectList` (2009:9831): flat `panel` sheet, close ✕ top left,
 * flame logo top right, 32px links right-aligned with their line icon on the right.
 */
export default function MainDrawer( { open, onOpenChange, items, footer }: Props ) {

    return (

        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent side="right" showCloseButton={false} className="w-full gap-0 border-0 bg-panel p-0 sm:max-w-[clamp(20rem,24.2vw,29.0625rem)]">

                <SheetTitle className="sr-only">メニュー</SheetTitle>
                <SheetDescription className="sr-only">Grinoteのメニュー</SheetDescription>

                <SheetClose aria-label="閉じる" className="absolute top-[clamp(1.25rem,4.44vh,3rem)] left-[13%] flex size-6 cursor-pointer items-center justify-center rounded-sm text-white/80 outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50">
                    <X className="size-5" strokeWidth={3}/>
                </SheetClose>

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="absolute top-[clamp(1rem,3.5vh,2.75rem)] right-[13%] w-[clamp(3.5rem,4.4vw,5.25rem)]"/>

                <nav className="mt-[clamp(6rem,20vh,13.5rem)] pr-[13%] pl-[8%]">
                    <ul className="flex flex-col gap-[clamp(0.75rem,1.56vw,1.875rem)]">
                        { items.map( item => <li key={item.key}> <Row item={item} close={() => onOpenChange( false )}/> </li> ) }
                    </ul>
                </nav>

                { footer && <div className="mt-auto flex flex-col gap-3 pr-[13%] pb-10 pl-[8%]"> {footer} </div> }

            </SheetContent>
        </Sheet>

    );

}
