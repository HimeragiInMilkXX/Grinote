import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/** Underline field look of the Figma task panel (right-aligned text, placeholder at 13% white). */
export const PANEL_INPUT = "h-auto min-h-[clamp(2.25rem,3.8dvh,2.9rem)] rounded-none border-0 border-b border-deep bg-transparent dark:bg-transparent px-0 py-1 text-right text-[clamp(1rem,1.05vw,1.25rem)] font-medium shadow-none placeholder:text-white/15 focus-visible:border-teal focus-visible:ring-0 disabled:bg-transparent disabled:dark:bg-transparent disabled:opacity-100 aria-invalid:border-destructive";

/**
 * The panel of the tree's trapezium (Figma `FORM`): a fixed title on top, a scrolling body (no scrollbar) and fixed
 * buttons at the bottom. Everything is right-aligned like the Figma frames.
 */
export function TaskPanelShell( { title, chips, children, footer }: { title: string; chips?: ReactNode; children: ReactNode; footer?: ReactNode } ) {

    return (

        <div className="flex h-full min-h-0 flex-col pt-[11dvh] pr-[5vw] pb-[8dvh] pl-[2.4vw]">

            <h2 className="shrink-0 text-right text-[clamp(1.75rem,2.1vw,2.5rem)] leading-tight font-medium text-white">{title}</h2>

            { chips && <div className="mt-2 flex shrink-0 flex-wrap justify-end gap-1.5">{chips}</div> }

            <div className="mt-[2.4dvh] min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <div className="flex flex-col gap-[clamp(.5rem,1.6dvh,1.25rem)] pb-4 text-right">{children}</div>
            </div>

            { footer && <div className="mt-[2.4dvh] flex shrink-0 justify-end gap-[1vw]">{footer}</div> }

        </div>

    );

}

/** A labelled field: small right-aligned label, then the control. */
export function PanelField( { label, htmlFor, labelAddon, children, error, className }: { label: ReactNode; htmlFor?: string; labelAddon?: ReactNode; children: ReactNode; error?: string; className?: string } ) {

    return (

        <div className={cn( "flex flex-col items-end gap-0.5", className )}>

            <div className="flex items-center gap-2 text-[clamp(.8rem,.83vw,1rem)] font-medium text-white">
                { labelAddon }
                <label htmlFor={htmlFor}>{label}</label>
            </div>

            <div className="flex w-full flex-col items-end">{children}</div>

            { error && <p role="alert" className="text-xs text-destructive">{error}</p> }

        </div>

    );

}

/** Section heading of the panel (`実行設定`). */
export function PanelSection( { children, dim, addon }: { children: ReactNode; dim?: boolean; addon?: ReactNode } ) {

    return (
        <div className="mt-[1.6dvh] flex items-center justify-end gap-3">
            { addon }
            <h3 className={cn( "text-[clamp(1.1rem,1.25vw,1.5rem)] font-medium text-white", dim && "opacity-65" )}>{children}</h3>
        </div>
    );

}

/** Teal / red / dark rectangular panel buttons (Figma 194×56). */
export const PANEL_BUTTON = "inline-flex h-[clamp(2.5rem,5.2dvh,3.5rem)] min-w-[clamp(7rem,10.1vw,12rem)] cursor-pointer items-center justify-center rounded-none px-4 text-[clamp(1rem,1.25vw,1.5rem)] font-medium text-white outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";
export const PANEL_BUTTON_TEAL = `${PANEL_BUTTON} bg-teal hover:bg-teal/85`;
export const PANEL_BUTTON_DANGER = `${PANEL_BUTTON} bg-destructive hover:bg-destructive/85`;
export const PANEL_BUTTON_DARK = `${PANEL_BUTTON} bg-selected hover:bg-selected/70`;

/** A small chip under the panel title (`Badge / TreeNodeMeta`). */
export function MetaChip( { children, tone = "default", title }: { children: ReactNode; tone?: "default" | "teal" | "amber"; title?: string } ) {

    return (
        <span title={title} className={cn(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
            tone === "default" && "bg-deep/70 text-white/90",
            tone === "teal" && "bg-deep/70 text-teal",
            tone === "amber" && "bg-deep/70 text-highlight",
        )}>{children}</span>
    );

}
