"use client"

import { cn } from "@/lib/utils";
import { MENU_CLASS, MENU_ITEM } from "./flow-context-menu";

interface NodeContextMenuProps {

    x: number;
    y: number;
    /** タスクを編集 */
    startViewing: () => void;
    deleteNode: () => void;
    duplicateNode: ( e: React.MouseEvent ) => void;
    /** マテリアルを紐づけ (saved nodes only) */
    linkMaterials: () => void;
    canLinkMaterials: boolean;

}

/** Figma `Menu / Flow / CanvasAndNodeContextMenus` (node): edit, duplicate, link materials, delete. */
const NodeContextMenu = ( { x, y, startViewing, deleteNode, duplicateNode, linkMaterials, canLinkMaterials }: NodeContextMenuProps ) => {
    return (
        <div role="menu" aria-label="タスク操作" style={{ left: x, top: y }} className={MENU_CLASS}>
            <button role="menuitem" className={MENU_ITEM} onClick={startViewing}> タスクを編集 </button>
            <button role="menuitem" className={MENU_ITEM} onClick={duplicateNode}> 複製する </button>
            <button role="menuitem" className={cn( MENU_ITEM, !canLinkMaterials && "cursor-not-allowed opacity-45 hover:bg-transparent" )} onClick={linkMaterials} disabled={!canLinkMaterials} title={ canLinkMaterials ? undefined : "ツリーを保存してからリンクできます" }> マテリアルを紐づけ </button>
            <button role="menuitem" className={cn( MENU_ITEM, "text-destructive" )} onClick={deleteNode}> 削除する </button>
        </div>
    )
}

export default NodeContextMenu
