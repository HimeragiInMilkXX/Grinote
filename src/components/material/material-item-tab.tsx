"use client"

import { TabsContent } from "../ui/tabs"
import { cn } from "cn"
import MaterialViewer from "./material-viewer";

const MaterialItemTab = ( { className = '', project_id, material_id }: { className?: string, project_id: string, material_id: number } ) => {

    return (
        // Memo-only materials scroll inside the tab; other types fill it with the resizable split (see MaterialSplit), so the tab stops scrolling.
        <TabsContent keepMounted value={String(material_id)} className={cn(className, "px-6 pb-6 rounded-xl shadow border flex flex-col gap-3 relative w-full max-w-full min-h-0 overflow-scroll scrollbar-none has-[[data-slot=material-split]]:h-full has-[[data-slot=material-split]]:overflow-hidden")}>
            <MaterialViewer project_id={project_id} material_id={material_id} className="flex-1" />
        </TabsContent>
    )
}

export default MaterialItemTab
