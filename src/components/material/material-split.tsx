"use client"

import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { cn } from "cn"
import { Ref } from "react"
import { PanelImperativeHandle, useDefaultLayout } from "react-resizable-panels"

/**
 * Viewer above, memo below, with a drag handle between them. The memo panel can collapse.
 * The split is saved in localStorage under `layoutId` (so the tabs and the sheet keep their own split).
 * Iframes ignore the pointer while the handle is dragged, so an embedded page never swallows the drag.
 * Render this only on the client (useDefaultLayout reads localStorage): MaterialViewer mounts it after the material has loaded.
 */
const MaterialSplit = ( { layoutId, view, memo, memoRef, onMemoCollapsedChange, className = "" }: {
    layoutId: string,
    view: React.ReactNode,
    memo: React.ReactNode,
    memoRef: Ref<PanelImperativeHandle | null>,
    onMemoCollapsedChange: ( collapsed: boolean ) => void,
    className?: string,
} ) => {

    const { defaultLayout, onLayoutChanged } = useDefaultLayout( { id: layoutId, storage: localStorage } );

    return (
        <ResizablePanelGroup data-slot="material-split" orientation="vertical" defaultLayout={defaultLayout} onLayoutChanged={onLayoutChanged} className={cn( "min-h-0 [&:has([data-separator=active])_iframe]:pointer-events-none", className )}>
            <ResizablePanel id="material-view-pane" defaultSize="65" minSize={200} className="flex flex-col">
                { view }
            </ResizablePanel>
            <ResizableHandle withHandle className="my-1 bg-border hover:bg-muted-foreground/40 [&>div]:h-10 [&>div]:w-1.5 [&>div]:bg-muted-foreground/40" />
            <ResizablePanel id="material-memo-pane" defaultSize="35" minSize={160} collapsible collapsedSize={0} panelRef={memoRef}
                onResize={size => onMemoCollapsedChange( size.inPixels < 1 )} className="flex flex-col">
                { memo }
            </ResizablePanel>
        </ResizablePanelGroup>
    )

}

export default MaterialSplit
