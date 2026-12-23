import { ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, ContextMenuCheckboxItem } from "../ui/context-menu"
import { Material } from "@/types/materials";
import MaterialEditPanel, { MaterialEditPanelHandle } from "./edit/material-edit-panel";
import { useRef, useState } from "react";
import LinkNodesDialog from "./link/link-nodes-dialog";
import { useAtomValue, useSetAtom } from "jotai";
import { materialBusyIdsAtom, materialListVersionAtom } from "@/atoms/material_atoms";
import { cn } from "cn";

type MaterialRowContextMenuProps = {

    rowRender: React.ReactElement;
    material: Material;

    view: () => void
    deleteMat: () => void;
    reloadList: () => void;
    toggleFavourite: () => void;
    togglePin: () => void;

}

// same look as the dropdown / select menus: no box per item, the focused item gets the accent background
const ITEM = "py-2.5 pr-9 pl-4 text-[15px] leading-normal font-medium text-white focus:bg-accent focus:text-white";
const BUSY = "opacity-42";

const MaterialRowContextMenu = ( { rowRender, material, view, deleteMat, reloadList, toggleFavourite, togglePin }: MaterialRowContextMenuProps ) => {

    const materialEditPanelRef = useRef<MaterialEditPanelHandle>(null);

    const [ linkOpen, setLinkOpen ] = useState( false );

    const bumpVersion = useSetAtom( materialListVersionAtom );

    // Figma `Menu / MaterialRow / BusyState`: every action is off while this material is being deleted
    const busy = useAtomValue( materialBusyIdsAtom ).includes( material.id );

    return (
        <>
            <MaterialEditPanel ref={materialEditPanelRef} material={material} reloadList={reloadList}/>
            <LinkNodesDialog project_id={material.project_id} material_id={material.id} material_name={material.name}
                open={linkOpen} onOpenChange={setLinkOpen} onSaved={() => bumpVersion( v => v + 1 )} />
            <ContextMenu>
                <ContextMenuTrigger render={rowRender}/>
                <ContextMenuContent side="bottom" align="start" className="flex min-w-52 flex-col gap-0.5">

                    { busy && <p className="px-4 py-2 text-[12px] leading-normal font-bold text-warning"> 処理中…（アップロード / 削除） </p> }

                    <ContextMenuItem disabled={busy} className={cn( ITEM, busy && BUSY )} onClick={view}> 閲覧 </ContextMenuItem>
                    <ContextMenuItem disabled={busy} className={cn( ITEM, busy && BUSY )} onClick={ () => {

                        if( !materialEditPanelRef.current ) return;
                        materialEditPanelRef.current.toggleOpen();

                    }}> 編集 </ContextMenuItem>
                    <ContextMenuItem disabled={busy} className={cn( ITEM, busy && BUSY )} onClick={() => setLinkOpen( true )}> タスクにリンク </ContextMenuItem>
                    <ContextMenuCheckboxItem disabled={busy} checked={material.is_favourite} className={cn( ITEM, busy && BUSY )} onClick={toggleFavourite}> お気に入り </ContextMenuCheckboxItem>
                    <ContextMenuCheckboxItem disabled={busy} checked={!!material.pinned_at} className={cn( ITEM, busy && BUSY )} onClick={togglePin}> ピン留め </ContextMenuCheckboxItem>
                    <ContextMenuItem disabled={busy} variant="destructive" className={cn( ITEM, "text-destructive focus:bg-destructive/15 focus:text-destructive", busy && BUSY )} onClick={deleteMat}> 削除 </ContextMenuItem>

                </ContextMenuContent>
            </ContextMenu>
        </>
    )
}

export default MaterialRowContextMenu
