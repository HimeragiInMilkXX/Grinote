import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/** Underline look of every settings field (Figma: 41px high, `#2c1826` bottom line, 20px text); teal on focus, red when invalid. */
export const UNDERLINE = "h-[41px] w-full min-w-0 rounded-none border-0 border-b border-deep bg-transparent px-[17px] py-0 text-[clamp(1rem,1.04vw,1.25rem)] font-medium text-white shadow-none ring-0 outline-none transition-colors focus-visible:border-teal focus-visible:ring-0 aria-invalid:border-destructive aria-invalid:ring-0 disabled:cursor-default disabled:bg-transparent disabled:opacity-100 dark:disabled:bg-transparent md:text-[clamp(1rem,1.04vw,1.25rem)]";

/** The 編集 / 保存 / 取消 / リセット buttons of the panel (Figma: 153×44, square). */
export const PANEL_BUTTON = "h-[clamp(2.5rem,4.08dvh,2.75rem)] w-[clamp(6.5rem,7.96vw,9.5rem)] rounded-none text-[clamp(.875rem,.83vw,1rem)] font-medium";

/** Label (24px) + control + optional hint and error, as in the Figma `Container / …` fields. */
export function SettingsField( { id, label, aside, hint, error, children, className }: {
    id?: string;
    label: ReactNode;
    /** at the right of the label: a lock note, an edit button … */
    aside?: ReactNode;
    hint?: ReactNode;
    error?: string;
    children: ReactNode;
    className?: string;
} ) {

    return (
        <div className={cn( "flex flex-col gap-[11px]", className )}>
            <div className="flex min-h-7 items-center justify-between gap-4">
                <label htmlFor={id} className="text-[clamp(1.1rem,1.25vw,1.5rem)] leading-normal font-medium text-white">{label}</label>
                {aside}
            </div>
            {children}
            { hint && <p className="text-[clamp(.75rem,.83vw,1rem)] font-medium text-white/30">{hint}</p> }
            { error && <p role="alert" className="text-right text-[clamp(.75rem,.7vw,.875rem)] text-destructive">{error}</p> }
        </div>
    );

}

/** Figma `Container / 変更不可`. */
export const LockedNote = ( { className }: { className?: string } ) => (
    <span className={cn( "inline-flex items-center gap-[5px] text-[clamp(.8rem,.83vw,1rem)] font-medium whitespace-nowrap text-[#967e8f]", className )}>
        <LockIcon/> 変更不可
    </span>
);

function LockIcon() {
    return (
        <svg aria-hidden viewBox="0 0 24 24" className="size-[clamp(.9rem,1.04vw,1.25rem)]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>
        </svg>
    );
}

/** One row of the action tab: title and description at the left, the button(s) at the right. */
export function ActionRow( { title, description, children }: { title: ReactNode; description: ReactNode; children: ReactNode } ) {

    return (
        <div className="flex items-center justify-between gap-6">
            <div className="flex min-w-0 flex-col gap-3 font-medium">
                <p className="text-[clamp(1.1rem,1.25vw,1.5rem)] leading-tight text-white">{title}</p>
                <p className="text-[clamp(.85rem,1.04vw,1.25rem)] leading-tight text-white/60">{description}</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5">{children}</div>
        </div>
    );

}
