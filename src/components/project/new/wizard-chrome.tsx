"use client";

import { clearNewProjectAtomValue, getNewProjectValueAtomValue } from "@/atoms/new_project_atom";
import { confirmDialog } from "@/components/miscellaneous/confirm-dialog";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";

function hasWizardDraft(): boolean {

    const draft = getNewProjectValueAtomValue();
    return Boolean(
        draft.final_goal?.trim() ||
        draft.character_id !== undefined ||
        draft.name?.trim() ||
        draft.description?.trim() ||
        ( draft.work_days && draft.work_days.length > 0 )
    );

}

/** Cancels the new-project wizard (confirming if the user entered anything) and returns to /dashboard. */
export function useWizardCancel( hasLocalInput?: () => boolean ) {

    const router = useRouter();

    return async () => {

        if( hasLocalInput?.() || hasWizardDraft() ) {

            const ok = await confirmDialog( {
                title: "プロジェクト作成を中止しますか？",
                description: "入力した内容は保存されません。",
                confirmLabel: "中止する",
                cancelLabel: "作成に戻る",
                destructive: true,
            } );

            if( !ok ) return;

        }

        clearNewProjectAtomValue();
        router.push( "/dashboard" );

    };

}

/** Top-left Grinote flame mark (Figma `LOGO` at 4.22% left, 5.93% top). Interactive when `onClick` is supplied. */
export function WizardLogo( { onClick, className }: { onClick?: () => void; className?: string } ) {

    const base = cn(
        "absolute left-[clamp(1rem,4.22vw,5rem)] top-[clamp(1rem,5.93dvh,4rem)] z-20 w-[clamp(2.25rem,3.125vw,3.75rem)]",
        className,
    );

    if( onClick ) {

        return (
            <button
                type="button"
                onClick={onClick}
                aria-label="ダッシュボードに戻る"
                className={cn( base, "cursor-pointer rounded-sm outline-none transition-opacity hover:opacity-85 focus-visible:ring-3 focus-visible:ring-ring/50" )}
            >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="block w-full"/>
            </button>
        );

    }

    return (
        <div aria-hidden className={base}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/shell/nav/logo.svg" alt="" className="block w-full"/>
        </div>
    );

}

/** Top-right `✕` cancel button (Figma `CROSS` at 4.22% right, 6.85% top). */
export function WizardCloseButton( { onClick, className }: { onClick: () => void; className?: string } ) {

    return (
        <button
            type="button"
            onClick={onClick}
            aria-label="プロジェクト作成を中止"
            className={cn(
                "absolute right-[clamp(1rem,4.22vw,5rem)] top-[clamp(1.25rem,6.85dvh,4.625rem)] z-20 flex size-[clamp(2rem,2.2vw,2.5rem)] cursor-pointer items-center justify-center rounded-sm text-white/80 outline-none transition-colors hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50",
                className,
            )}
        >
            <X aria-hidden className="size-[clamp(1.35rem,1.5vw,1.75rem)]" strokeWidth={2.2}/>
        </button>
    );

}

/** Bottom-left `< 前へ` back button (Figma `2009:8918` / `2009:9188`). */
export function WizardBackButton( { onClick, className }: { onClick: () => void; className?: string } ) {

    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                "absolute bottom-[clamp(1.25rem,5.2dvh,3.5rem)] left-[clamp(1rem,4.22vw,5rem)] z-20 cursor-pointer rounded-sm text-[clamp(.9rem,1.04vw,1.25rem)] leading-normal font-light whitespace-nowrap text-[#cacaca] outline-none transition-colors hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50",
                className,
            )}
        >
            {"< 前へ"}
        </button>
    );

}
