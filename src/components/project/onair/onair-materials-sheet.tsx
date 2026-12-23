"use client"

import { getNodeLinks } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import LinkedMaterialsList from "@/components/material/link/linked-materials-list"
import { currentMaterialTabAtom, openedMaterialTabsAtom } from "@/components/material/material-tabs"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { MaterialSummary } from "@/types/materials"
import { useSetAtom } from "jotai"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

type Props = {
    open: boolean
    onOpenChange: ( open: boolean ) => void
    project_id: string
    /** null for a 単発タスク (nothing can be linked to it) */
    node_id: string | null
    initialMaterials: MaterialSummary[]
    /** reports the count to the 資料 slot */
    onCount: ( count: number ) => void
}

/**
 * Figma `OnAir / LinkedMaterialsOpen`: the materials linked to the task, in a right sheet opened from the 資料 slot.
 * A click opens the material (with its memo) in the viewer sheet without leaving the page and the timer keeps
 * running; the small button of each row opens its tab on the materials page instead.
 */
const OnAirMaterialsSheet = ( { open, onOpenChange, project_id, node_id, initialMaterials, onCount }: Props ) => {

    const router = useRouter();
    const [ materials, setMaterials ] = useState<MaterialSummary[]>( initialMaterials );
    const setOpenedTabs = useSetAtom( openedMaterialTabsAtom );
    const setCurrentTab = useSetAtom( currentMaterialTabAtom );

    // links may change in the node panel or on the materials page
    useEffect( () => {

        if( !node_id ) return;
        getNodeLinks( project_id, node_id ).then( setMaterials ).catch( () => {} );

    }, [ project_id, node_id ] );

    useEffect( () => onCount( materials.length ), [ materials.length, onCount ] );

    const openInPage = ( m: MaterialSummary ) => {

        setOpenedTabs( tabs => tabs.some( t => t.id === m.id ) ? tabs : [ ...tabs, { id: m.id, name: m.name } ] );
        setCurrentTab( String( m.id ) );
        router.push( `/project/${project_id}/materials` );

    };

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent side="right" className="w-[min(92vw,27.5rem)] gap-3 bg-dark p-5 sm:max-w-none">
                <SheetHeader className="p-0 pr-8">
                    <SheetTitle className="text-sm font-semibold text-white">
                        { node_id ? `このタスクのマテリアル（${materials.length}）` : "マテリアル" }
                    </SheetTitle>
                    <SheetDescription className="sr-only">タスクにリンクされたマテリアルの一覧</SheetDescription>
                </SheetHeader>

                { node_id
                    ? (
                        <>
                            <LinkedMaterialsList project_id={project_id} materials={materials} onOpenInPage={openInPage}
                                emptyText="リンクされたマテリアルはありません。ツリーのタスク詳細かマテリアル画面からリンクできます。"/>
                            { materials.length > 0 && <p className="text-[11px] text-white/60">クリックするとこの画面で開きます（タイマーは止まりません）。右のボタンでマテリアル画面のタブに移動します。</p> }
                        </>
                    )
                    : <p className="text-xs leading-relaxed text-white/70">単発タスクはツリーにないため、マテリアルはリンクされていません。マテリアル画面の資料は、タイマーを止めずに見られます。</p> }
            </SheetContent>
        </Sheet>
    )

}

export default OnAirMaterialsSheet
