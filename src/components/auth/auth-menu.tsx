"use client";

import { useState } from "react";
import { comingSoon, DRAWER_ITEMS } from "../navigation/drawer-items";
import MainDrawer, { type DrawerItem } from "../navigation/main-drawer";

/** Rows that need an account: shown at 65% and not clickable before sign-in (docs/ui-migration.md Q11). */
const NEEDS_ACCOUNT = new Set( [ "projects", "news", "assistant" ] );

/** signed out: アカウント → /account (the proxy / layout sends it to /login). */
const ITEMS: readonly DrawerItem[] = DRAWER_ITEMS.map( ( { soon, ...item } ) => ( {
    ...item,
    disabled: NEEDS_ACCOUNT.has( item.key ),
    onClick: soon && !NEEDS_ACCOUNT.has( item.key ) ? comingSoon : undefined,
} ) );

/** Top-right hamburger + right drawer of the auth / gate screens. */
export default function AuthMenu() {

    const [ open, setOpen ] = useState( false );

    return (

        <>
            <button
                type="button"
                aria-label="メニューを開く"
                onClick={() => setOpen( true )}
                className="absolute right-[clamp(1rem,3vw,3.5rem)] top-[clamp(1rem,2.6vw,3rem)] z-20 flex h-[clamp(1.3rem,1.78vw,2.125rem)] w-[clamp(1.75rem,2.4vw,2.875rem)] cursor-pointer flex-col justify-between rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
                <span className="h-[18%] rounded-full bg-white"/>
                <span className="h-[18%] rounded-full bg-white"/>
                <span className="h-[18%] rounded-full bg-white"/>
            </button>

            <MainDrawer open={open} onOpenChange={setOpen} items={ITEMS}/>
        </>

    );

}
