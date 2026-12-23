"use client";

import { useState } from "react";
import type { AccountActionResult } from "@/lib/account/errors";
import { PROVIDER_LABELS } from "@/lib/account/config";
import { formatDateTimeJa } from "@/lib/account/rules";
import type { Cooldown } from "@/lib/account/data";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { cn } from "@/lib/utils";

/** Buttons inside the /account panels (Figma: flat, 45px at 1920). */
export const PANEL_BUTTON = "h-[clamp(2.5rem,2.34vw,2.8125rem)] shrink-0 rounded-none px-4 text-[clamp(0.75rem,0.73vw,0.875rem)] font-normal";
/** The dark one (確認メールを送る / 保存 / 変更する ...). */
export const PANEL_BUTTON_DARK = "bg-[#3f1c34] text-white hover:bg-selected";
/** Small text under a field. */
export const PANEL_HINT = "text-[clamp(0.8125rem,0.83vw,1rem)] text-white/37";
/** The label above a field (Figma 20px regular). */
export const PANEL_LABEL = "text-[clamp(1rem,1.04vw,1.25rem)] font-normal text-white";

/** One panel of /account (Figma `Panel / …`: flat `field` tint, title 32px, optional action at the right). */
export function AccountSection( { title, description, action, children, className }: { title: string; description?: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode; className?: string } ) {

    return (
        <section className={cn( "flex min-h-0 flex-col gap-[clamp(0.75rem,0.83vw,1rem)] bg-field/55 p-[clamp(1rem,1.25vw,1.5rem)]", className )}>
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div className="flex min-w-0 flex-col gap-2.5">
                    <h3 className="text-[clamp(1.25rem,1.67vw,2rem)] leading-normal font-medium text-white"> {title} </h3>
                    { description && <p className={PANEL_HINT}> {description} </p> }
                </div>
                {action}
            </div>
            {children}
        </section>
    );

}

/** Why a field is locked: shown in a tooltip while hovering / focusing the locked controls. */
export function lockedReason( label: string, cooldown: Cooldown ): React.ReactNode {

    if( cooldown.allowed ) return null;

    return (
        <div className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-warning"> {label} </span>
            { cooldown.nextAt && <span> 次に変更できるのは {formatDateTimeJa( cooldown.nextAt )} です </span> }
        </div>
    );

}

/**
 * Wraps controls that are disabled for a reason. Hover or keyboard focus on the wrapper shows the reason
 * (a disabled control itself can't take hover or focus).
 */
export function LockedHint( { reason, children, className }: { reason: React.ReactNode | null; children: React.ReactNode; className?: string } ) {

    if( !reason ) return <div className={className}> {children} </div>;

    return (
        <Tooltip>
            <TooltipTrigger render={ <div tabIndex={0} className={cn( "rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50", className )}/> }>
                {children}
            </TooltipTrigger>
            <TooltipContent side="top" className="items-start text-left text-xs"> {reason} </TooltipContent>
        </Tooltip>
    );

}

/** "（Google連携）" next to an address that came from a linked Google / X account. */
export function emailSourceNote( sources: string[] ): string {

    const names = sources.filter( s => s !== "account" && s !== "email" ).map( s => PROVIDER_LABELS[ s as keyof typeof PROVIDER_LABELS ] ?? s );
    return names.length > 0 ? `（${names.join( "・" )}連携）` : "";

}

/** Last action result shown under a form. */
export function useActionMessage() {

    const [ result, setResult ] = useState<AccountActionResult | null>( null );

    const node = result ? (
        <p className={cn( "text-[clamp(0.8125rem,0.83vw,1rem)]", result.ok ? "text-teal" : "text-destructive" )} role={result.ok ? "status" : "alert"}>
            { result.ok ? result.message : result.error }
        </p>
    ) : null;

    return { setResult, node };

}
