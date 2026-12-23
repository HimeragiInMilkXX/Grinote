"use client"

import { Save, SquarePen } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"
import { toolButtonClass } from "../viewer-parts"
import { cn } from "cn"

/** Right end of the memo toolbar (Figma `Editor mode`): the unsaved notice, the save button and the editor mode. */
const MemoToolbarEnd = ( { saving, onSave }: { dirty?: boolean, saving: boolean, onSave: () => void } ) => (

    <>
        <button type="button" onClick={onSave} disabled={saving} className={cn( toolButtonClass, "bg-teal text-white hover:bg-teal hover:brightness-110" )}>
            { saving ? <>保存中… <Spinner/></> : <><Save className="size-5"/> 保存</> }
        </button>

        <p className="hidden items-center gap-3 text-[clamp(.875rem,.94vw,1.125rem)] font-medium whitespace-nowrap text-muted-foreground xl:flex"> <SquarePen className="size-6 text-white"/> HTML メモ </p>
    </>

)

export default MemoToolbarEnd
