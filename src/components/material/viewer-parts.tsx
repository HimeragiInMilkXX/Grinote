import { cn } from "@/lib/utils";

/**
 * Figma `Viewer toolbar` (54px, `subtle` bar, 16px / 14px padding): the source on the left (icon + file name or URL),
 * the tools of the viewer on the right.
 */
export const ViewerToolbar = ( { icon, name, nameClassName, end, className }: { icon: React.ReactNode, name: React.ReactNode, nameClassName?: string, end?: React.ReactNode, className?: string } ) => (

    <div className={cn( "flex h-[54px] shrink-0 items-center justify-between gap-4 bg-surface-subtle pr-3.5 pl-4", className )}>

        <div className="flex min-w-0 items-center gap-3.5">
            { icon }
            <p className={cn( "min-w-0 truncate text-[clamp(1rem,1.09vw,1.3125rem)] leading-normal font-medium text-white", nameClassName )}>{ name }</p>
        </div>

        { end && <div className="flex shrink-0 items-center gap-[9px]">{ end }</div> }

    </div>

)

/** Figma tool button of the viewer toolbars (`surface/tool`, 48×44). */
export const toolButtonClass = "flex h-11 min-w-12 shrink-0 cursor-pointer items-center justify-center gap-2 bg-transparent px-3 text-[16px] font-medium text-white outline-none transition-colors hover:bg-surface-control focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-50";

/** The window of the viewer (Figma `PDF viewport` / `Media player` / `Iframe area`, 595px high; it fills its parent in the sheet). */
export const ViewerViewport = ( { fill, className, children }: { fill?: boolean, className?: string, children: React.ReactNode } ) => (

    <div className={cn( "relative min-w-0 overflow-hidden bg-selected", fill ? "min-h-48 flex-1" : "h-[clamp(320px,55dvh,595px)] shrink-0", className )}>
        {children}
    </div>

)

/** Figma `File details` (38px): format and permission on the left, the update date on the right. */
export const ViewerFileDetails = ( { left, center, right }: { left: React.ReactNode, center?: React.ReactNode, right: React.ReactNode } ) => (

    <div className="flex h-[38px] shrink-0 items-center justify-between gap-4 text-[clamp(.875rem,.94vw,1.125rem)] leading-normal whitespace-nowrap text-muted-foreground">
        <p className="shrink-0 font-medium">{ left }</p>
        <div className="flex min-w-0 flex-1 justify-center overflow-hidden">{ center }</div>
        <p className="shrink-0">{ right }</p>
    </div>

)
