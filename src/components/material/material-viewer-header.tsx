"use client"

import { getMaterialLinks } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import { materialListVersionAtom } from "@/atoms/material_atoms"
import { Material } from "@/types/materials"
import { useAtomValue } from "jotai"
import { Link2 } from "lucide-react"
import { useEffect, useState } from "react"
import LinkNodesDialog from "./link/link-nodes-dialog"
import { MaterialFlagButtons } from "./material-flag-buttons"
import { MaterialTypeBadge } from "./material-ui"
import { useMaterialActions } from "./use-material-actions"
import { cn } from "@/lib/utils"

/** The tasks a material is linked to (chips). */
export const useMaterialLinks = ( material: Material ) => {

    const version = useAtomValue( materialListVersionAtom );

    const [ links, setLinks ] = useState<{ id: string, task_name: string }[]>( [] );

    useEffect( () => {

        getMaterialLinks( material.project_id, material.id ).then( setLinks ).catch( () => setLinks( [] ) );

    }, [ material.project_id, material.id, version ] );

    return links;

}

export const LinkedTaskChips = ( { material, className }: { material: Material, className?: string } ) => {

    const links = useMaterialLinks( material );

    if( links.length === 0 ) return null;

    return (
        <div className={cn( "flex min-w-0 flex-wrap gap-1.5", className )} aria-label="リンクしているタスク">
            { links.map( l => <span key={l.id} className="max-w-48 truncate rounded-full bg-surface-control px-2.5 py-0.5 text-xs text-white"> { l.task_name } </span> ) }
        </div>
    )

}

/** Favourite, pin and "link to task" as the 44px tool buttons of the viewer header (+ extra `actions`). */
export const MaterialHeaderTools = ( { material, onChange, actions }: { material: Material, onChange: ( patch: Partial<Material> ) => void, actions?: React.ReactNode } ) => {

    const { toggleFavourite, togglePin, bumpVersion } = useMaterialActions();

    const [ linkOpen, setLinkOpen ] = useState( false );

    return (
        <div className="flex items-center gap-[9px]">
            <MaterialFlagButtons tool size={20}
                isFavourite={material.is_favourite}
                isPinned={!!material.pinned_at}
                onFavourite={async () => { const v = await toggleFavourite( material ); if( v !== null ) onChange( { is_favourite: v } ); }}
                onPin={async () => { const v = await togglePin( material ); if( v !== false ) onChange( { pinned_at: v } ); }}
            />
            <button type="button" onClick={() => setLinkOpen( true )} title="タスクにリンク" aria-label="タスクにリンク"
                className="flex size-11 cursor-pointer items-center justify-center bg-transparent text-white outline-none hover:bg-surface-control focus-visible:ring-2 focus-visible:ring-ring">
                <Link2 size={20}/>
            </button>
            { actions }
            <LinkNodesDialog project_id={material.project_id} material_id={material.id} material_name={material.name}
                open={linkOpen} onOpenChange={setLinkOpen} onSaved={() => bumpVersion( v => v + 1 )} />
        </div>
    )

}

/** Name, type, favourite/pin buttons, "link to task" button, extra `actions` and linked-task chips: the title of a material in a sheet. */
const MaterialViewerHeader = ( { material, onChange, actions }: { material: Material, onChange: ( patch: Partial<Material> ) => void, actions?: React.ReactNode } ) => {

    return (
        <div className="flex min-w-0 flex-col gap-1.5 pb-3">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
                <h3 className="min-w-0 truncate text-2xl font-semibold text-white"> { material.name } </h3>
                <MaterialTypeBadge type={material.type} className="h-7 w-24 text-sm"/>
                <MaterialHeaderTools material={material} onChange={onChange} actions={actions}/>
            </div>
            <LinkedTaskChips material={material}/>
        </div>
    )

}

export default MaterialViewerHeader
