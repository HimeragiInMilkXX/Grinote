"use client"

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { MaterialSummary, materialTypeCaptions } from "@/types/materials"
import { ExternalLink, Heart, Pin } from "lucide-react"
import { useState } from "react"
import MaterialViewer from "../material-viewer"
import { useAtomValue } from "jotai"
import { memoUnsavedAtom } from "@/atoms/material_atoms"
import { confirmDialog } from "@/components/miscellaneous/confirm-dialog"
import { MATERIAL_TYPE_META } from "../material-ui"
import { cn } from "@/lib/utils"

/**
 * Clickable list of materials. By default clicking opens the material (with its memo) in a
 * right-side sheet without leaving the page; `onOpen` replaces that. `onOpenInPage` adds a small button per
 * row that opens the material's tab on the materials page (on-air, Figma `OnAir / LinkedMaterialsOpen`).
 */
const LinkedMaterialsList = ( { project_id, materials, emptyText = "リンクされたマテリアルはありません", onOpen, onOpenInPage }: { project_id: string, materials: MaterialSummary[], emptyText?: string, onOpen?: ( material: MaterialSummary ) => void, onOpenInPage?: ( material: MaterialSummary ) => void } ) => {

    const [ openId, setOpenId ] = useState<number | null>( null );
    const unsavedMemoIds = useAtomValue( memoUnsavedAtom );

    const closeSheet = async () => {
        if( openId !== null && unsavedMemoIds.includes( openId ) && !await confirmDialog( {
            title: "保存されていないメモの変更があります",
            description: "閉じると、メモの編集内容が失われます",
            confirmLabel: "破棄して閉じる",
            cancelLabel: "編集に戻る",
            destructive: true,
        } ) ) return;
        setOpenId( null );
    }

    return (
        <>
            { materials.length === 0
                ? <p className="text-sm text-muted-foreground"> { emptyText } </p>
                : (
                    <ul className="flex flex-col gap-2">
                        { materials.map( m => {
                            const meta = MATERIAL_TYPE_META[ m.type ];
                            return (
                                <li key={m.id} className="flex items-stretch gap-1">
                                    <button type="button" onClick={() => onOpen ? onOpen( m ) : setOpenId( m.id )}
                                        className="flex min-w-0 grow cursor-pointer flex-col items-start gap-1 bg-surface-row px-3 py-2.5 text-left outline-none transition-colors hover:bg-surface-control focus-visible:ring-3 focus-visible:ring-ring/50">
                                        <span className="flex w-full items-center gap-2">
                                            <span className="truncate text-[13px] font-semibold text-white">{ m.name }</span>
                                            { m.pinned_at && <Pin size={12} className="shrink-0 rotate-45 fill-teal text-teal"/> }
                                            { m.is_favourite && <Heart size={12} className="shrink-0 fill-rose text-rose"/> }
                                        </span>
                                        <span className={cn( "text-[11px] leading-none", meta.text )}>{ materialTypeCaptions[ m.type ] }・{ meta.hint }</span>
                                    </button>
                                    { onOpenInPage && (
                                        <button type="button" aria-label={`「${m.name}」をマテリアル画面で開く`} title="マテリアル画面で開く" onClick={() => onOpenInPage( m )}
                                            className="flex w-9 shrink-0 cursor-pointer items-center justify-center bg-surface-row text-white/70 outline-none transition-colors hover:bg-surface-control hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50">
                                            <ExternalLink size={14}/>
                                        </button>
                                    ) }
                                </li>
                            );
                        } ) }
                    </ul>
                ) }
            <Sheet open={openId !== null} onOpenChange={open => { if( !open ) closeSheet() }}>
                {/* flex column: the viewer fills the sheet's height (memo-only materials scroll inside it) */}
                <SheetContent side="right" className="flex flex-col w-[95vw]! max-w-none! sm:max-w-3xl! xl:max-w-5xl! overflow-y-auto p-6">
                    <SheetHeader className="sr-only"><SheetTitle> マテリアル </SheetTitle></SheetHeader>
                    { openId !== null && <MaterialViewer project_id={project_id} material_id={openId} memoHeightClass="h-[40vh]" layoutId="material-viewer-sheet-split" className="flex-1" /> }
                </SheetContent>
            </Sheet>
        </>
    )

}

export default LinkedMaterialsList
