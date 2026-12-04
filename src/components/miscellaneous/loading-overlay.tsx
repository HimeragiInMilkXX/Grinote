"use client";

import { atom, useAtom } from "jotai"
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Spinner } from "@/components/ui/spinner";

/** true, or a message to show, while a blocking action (often ending in a redirect) runs. */
export const isLoadingAtom = atom<boolean | string>(false);

const LoadingOverlay = () => {

    const [ isLoading, setIsLoading ] = useAtom(isLoadingAtom);

    const pathname = usePathname();

    useEffect( () => setIsLoading( false ), [pathname] );

    if( !isLoading ) return null;

    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-white/60 backdrop-blur-[2px] animate-in fade-in-0 duration-200" aria-busy="true" aria-live="polite">
            <div className="flex items-center gap-3 rounded-2xl border bg-card px-5 py-3 text-sm shadow-lg">
                <Spinner className="size-5"/>
                <span>{ typeof isLoading === "string" ? isLoading : "読み込み中…" }</span>
            </div>
        </div>
    )
}

export default LoadingOverlay
