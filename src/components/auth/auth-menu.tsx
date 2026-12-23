"use client";

import { useState } from "react";
import { Bell, Bot, Cat, FolderOpen, House, Info, User } from "lucide-react";
import MainDrawer, { type DrawerItem } from "../navigation/main-drawer";

/** Figma `Panel / MainDrawer` (7 items) for the pages before sign-in (docs/ui-migration.md Q11). */
const ITEMS: readonly DrawerItem[] = [
    { key: "account", label: "アカウント", icon: User, href: "/account" },   // signed out: the proxy / layout sends it to /login
    { key: "projects", label: "プロジェクト", icon: FolderOpen, disabled: true },
    { key: "news", label: "お知らせ", icon: Bell, disabled: true },
    { key: "assistant", label: "アシスタント", icon: Bot, disabled: true },
    { key: "characters", label: "キャラクター", icon: Cat },                    // character catalogue: not built yet
    { key: "contact", label: "問い合わせ", icon: Info },                       // not built yet
    { key: "top", label: "サイトトップ", icon: House, href: "/" },
];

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
