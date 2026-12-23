import { cn } from "@/lib/utils";

/** Figma `Card / FeedPreview` · `EffectPreview` · `StreakPreview`: the `selected` card inside an inventory dialog. */
export function PreviewCard( { className, children }: { className?: string; children: React.ReactNode } ) {

    return <div className={cn( "flex flex-col gap-1.5 rounded-lg bg-selected px-3.5 py-3 text-xs text-white/85", className )}>{children}</div>;

}

/** The teal first line of a preview card. */
export const PreviewTitle = ( { children }: { children: React.ReactNode } ) => <p className="text-[13px] font-semibold text-teal">{children}</p>;

/** Figma `Alert / IngredientWasteWarning`: amber outline, amber title, small white text. */
export function NoticeCard( { title, tone = "amber", children }: { title: string; tone?: "amber" | "teal"; children?: React.ReactNode } ) {

    return (
        <div role="note" className={cn( "flex flex-col gap-1 rounded-lg border bg-selected px-3 py-2.5", tone === "amber" ? "border-amber/70" : "border-teal/50" )}>
            <p className={cn( "text-xs font-semibold", tone === "amber" ? "text-amber" : "text-teal" )}>{title}</p>
            { children && <div className="flex flex-col gap-0.5 text-[11px] text-white/80">{children}</div> }
        </div>
    );

}

/** Figma stepper (`Control / QuantityStepper`, `Row / MailboxItemStepper`): − value ＋. */
export function StepperButton( { children, label, ...props }: React.ComponentProps<"button"> & { label: string } ) {

    return (
        <button type="button" aria-label={label} {...props}
            className={cn( "cursor-pointer px-1 text-[15px] font-bold text-white/85 outline-none hover:text-white focus-visible:text-teal disabled:cursor-not-allowed disabled:opacity-35", props.className )}>
            {children}
        </button>
    );

}
