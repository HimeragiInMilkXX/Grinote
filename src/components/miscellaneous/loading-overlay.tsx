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
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-backdrop animate-in fade-in-0 duration-200" aria-busy="true" aria-live="polite">
            <div className="flex flex-col items-center gap-3 rounded-[10px] border border-line bg-popover px-6 py-5 text-[13px] font-medium text-foreground/90">
                <Spinner className="size-9 text-primary"/>
                <span>{ typeof isLoading === "string" ? isLoading : "読み込み中…" }</span>
            </div>
        </div>
    )
}

export default LoadingOverlay
