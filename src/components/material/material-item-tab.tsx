"use client"

import { TabsContent } from "../ui/tabs"
import { cn } from "cn"
import MaterialViewer from "./material-viewer";

/** One opened material (kept mounted, so switching tabs doesn't drop memo edits). */
const MaterialItemTab = ( { className = '', project_id, project_name, material_id }: { className?: string, project_id: string, project_name: string, material_id: number } ) => {

    return (
        <TabsContent keepMounted value={String(material_id)} className={cn( className, "min-h-0" )}>
            <MaterialViewer project_id={project_id} project_name={project_name} material_id={material_id} layout="page" />
        </TabsContent>
    )
}

export default MaterialItemTab
