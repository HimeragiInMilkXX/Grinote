"use client"

import { errorText } from "@/lib/errors/display";
import { labelText } from "./label-combobox";
import { Material } from "@/types/materials"
import { useAtom, useSetAtom } from "jotai";
import { currentMaterialTabAtom, openedMaterialTabsAtom } from "./material-tabs";
import { useCallback } from "react";
import MaterialRowContextMenu from "./material-row-context-menu";
import { deleteMaterial } from "@/app/project/[projectId]/(ready)/materials/serverActions";
import { useMaterialActions } from "./use-material-actions";
import { toast } from "sonner";
import { confirmDialog } from "@/components/miscellaneous/confirm-dialog";
import { materialBusyIdsAtom } from "@/atoms/material_atoms";
import { ColorSwatch, colorText, formatMaterialDate, MATERIAL_COLUMNS, MaterialTypeBadge, MaterialTypeIcon } from "./material-ui";
import { Heart, Pin } from "lucide-react";
import { cn } from "cn";

type MaterialRowProps = {

    material: Material;
    reloadList: () => void;

}

const CELL = "flex h-full min-w-0 items-center pl-3 text-[clamp(.875rem,1.04vw,1.25rem)] leading-normal";

const MaterialRow = ( { material, reloadList }: MaterialRowProps ) => {

    const [ openedTabs, setOpenedTabs ] = useAtom(openedMaterialTabsAtom);
    const setCurrentTab = useSetAtom(currentMaterialTabAtom);
    const setBusy = useSetAtom( materialBusyIdsAtom );

    const { toggleFavourite, togglePin } = useMaterialActions();

    const view = useCallback( () => {

        const alreadyOpened = openedTabs.some( ( { id } ) => id === material.id )

        if( !alreadyOpened )
            setOpenedTabs( ot => [ ...ot, { id: material.id, name: material.name, type: material.type } ]);

        setCurrentTab( String(material.id) );

    }, [ openedTabs ] )

    const deleteMat = useCallback( async () => {

        const ok = await confirmDialog( {
            title: "資料を削除しますか？",
            description: `「${material.name}」を削除すると、タスクとのリンクも解除されます。この操作は元に戻せません`,
            confirmLabel: "削除",
            cancelLabel: "キャンセル",
            destructive: true,
        } );

        if( !ok ) return;

        const pending = toast.loading( "削除中…" );
        setBusy( ids => [ ...ids, material.id ] );

        try {

            await deleteMaterial(material);
            setOpenedTabs( ot => ot.filter( t => t.id !== material.id ) );

        } catch( e ) {

            toast.error( errorText( e, "削除できませんでした" ) );

        } finally {

            toast.dismiss( pending );
            setBusy( ids => ids.filter( id => id !== material.id ) );
            reloadList();

        }

    }, [ reloadList ] )

    return (

        <MaterialRowContextMenu

            material={material}

            view={view}
            deleteMat={deleteMat}
            reloadList={reloadList}
            toggleFavourite={() => toggleFavourite( material )}
            togglePin={() => togglePin( material )}

            rowRender={
                <div role="row" tabIndex={0} aria-label={`${material.name}を開く`} onClick={view} onKeyDown={e => { if( e.target === e.currentTarget && ( e.key === "Enter" || e.key === " " ) ) { e.preventDefault(); view(); } }}
                    className={cn( "grid h-[66px] shrink-0 cursor-pointer items-center bg-surface-row outline-none transition-colors hover:bg-surface-bookmark-active/45 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset", MATERIAL_COLUMNS )}>

                    <div role="cell" className="flex h-full min-w-0 items-center gap-4 pl-[18px]">
                        <span className="flex size-[37px] shrink-0 items-center justify-center bg-selected"><MaterialTypeIcon type={material.type}/></span>
                        <span className="min-w-0 truncate text-[clamp(1rem,1.15vw,1.375rem)] leading-normal font-medium text-white">{ material.name }</span>
                        { material.pinned_at && <Pin aria-label="ピン留め中" className="size-3.5 shrink-0 rotate-45 fill-teal text-teal"/> }
                        { material.is_favourite && <Heart aria-label="お気に入り" className="size-3.5 shrink-0 fill-rose text-rose"/> }
                    </div>

                    <div role="cell" className={cn( CELL, "font-medium text-white" )}><span className="truncate"> { labelText( material.label ) } </span></div>

                    <div role="cell" className={cn( CELL, "gap-3 font-medium text-white" )}>
                        <ColorSwatch color={material.color}/>
                        <span className="truncate">{ colorText( material.color ) }</span>
                    </div>

                    <div role="cell" className={CELL}><MaterialTypeBadge type={material.type} className="w-full max-w-[114px]"/></div>

                    <div role="cell" className={cn( CELL, "text-muted-foreground tabular-nums" )}> { formatMaterialDate( material.created_at ) } </div>
                    <div role="cell" className={cn( CELL, "text-white tabular-nums" )}> { formatMaterialDate( material.updated_at ) } </div>

                </div>
            }

        />

    )

}

export default MaterialRow
