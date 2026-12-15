"use client"

import { getNodeLinks } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import { assistantPageContextAtom } from "@/atoms/assistant_page_context_atom"
import LinkedMaterialsList from "@/components/material/link/linked-materials-list"
import { currentMaterialTabAtom, openedMaterialTabsAtom } from "@/components/material/material-tabs"
import { MaterialSummary } from "@/types/materials"
import { useSetAtom } from "jotai"
import { Paperclip } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

/**
 * The materials linked to the task being worked on. Clicking one opens (or focuses) its tab on the
 * materials page; the timer keeps running on the server meanwhile.
 */
const OnAirLinkedMaterials = ( { project_id, node_id, initialMaterials }: { project_id: string, node_id: string, initialMaterials: MaterialSummary[] } ) => {

    const router = useRouter();
    const [ materials, setMaterials ] = useState<MaterialSummary[]>( initialMaterials );
    const setPageContext = useSetAtom( assistantPageContextAtom );
    const setOpenedTabs = useSetAtom( openedMaterialTabsAtom );
    const setCurrentTab = useSetAtom( currentMaterialTabAtom );

    useEffect( () => {

        setPageContext( { page: "onair", node_id } );

        return () => setPageContext( { page: "other" } );

    }, [ node_id, setPageContext ] );

    // links may change in the node panel or on the materials page
    useEffect( () => {

        getNodeLinks( project_id, node_id ).then( setMaterials ).catch( () => {} );

    }, [ project_id, node_id ] );

    const open = ( m: MaterialSummary ) => {

        setOpenedTabs( tabs => tabs.some( t => t.id === m.id ) ? tabs : [ ...tabs, { id: m.id, name: m.name } ] );
        setCurrentTab( String( m.id ) );
        router.push( `/project/${project_id}/materials` );

    };

    return (
        <section className="flex flex-col gap-2 rounded-2xl border bg-card p-4">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold"><Paperclip size={16}/> このタスクのマテリアル（{ materials.length }）</h2>
            <LinkedMaterialsList project_id={project_id} materials={materials} onOpen={open}
                emptyText="リンクされたマテリアルはありません。ツリーのタスク詳細かマテリアル画面からリンクできます。" />
            { materials.length > 0 && <p className="text-xs text-muted-foreground">クリックするとマテリアル画面のタブで開きます（タイマーは止まりません）。</p> }
        </section>
    )

}

export default OnAirLinkedMaterials
