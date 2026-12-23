"use client"

import { useRef } from "react";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";
import PlainTextToolTip from "../miscellaneous/plain-text-tooltip";
import { cn } from "@/lib/utils";
import { Plus, Repeat, Save, Tag, Wand2 } from "lucide-react";

export interface ContextMenuProps {

    x: number;
    y: number;
    insertNewTask: (e: React.MouseEvent, isLoop?: boolean, isAction?: boolean ) => void;
    layoutNodes: () => void;
    saveGraph: () => void;
    insertByInput: ( nodes: string, edges: string ) => void;
    /** `AIにツリーを提案してもらう`: opens the assistant with a prefilled message */
    askAssistant: () => void;

}

export const MENU_CLASS = "fixed z-50 flex w-52 flex-col gap-0.5 rounded-lg bg-popover p-1.5 text-sm text-white shadow-xl ring-1 ring-line";
export const MENU_ITEM = "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm outline-none transition-colors hover:bg-selected focus-visible:bg-selected";

/** Figma `Menu / Flow / CanvasAndNodeContextMenus` (canvas): the graph actions, in the Figma style. */
const FlowContextMenu = ( { x, y, insertNewTask, layoutNodes, saveGraph, insertByInput, askAssistant }: ContextMenuProps ) => {

    const nodesTextareaRef = useRef<HTMLTextAreaElement>(null);
    const edgesTextareaRef = useRef<HTMLTextAreaElement>(null);

    return (
        <div role="menu" aria-label="グラフ操作" style={{ left: x, top: y }} className={MENU_CLASS}>

            <PlainTextToolTip
                children={<button role="menuitem" className={MENU_ITEM} onClick={saveGraph}><Save className="size-3.5"/> 保存 </button>}
                text="変更内容を保存"/>

            <PlainTextToolTip
                children={<button role="menuitem" className={MENU_ITEM} onClick={(e) => insertNewTask(e)}><Tag className="size-3.5"/> 新規レーベルノード </button>}
                text="レーベル用のノード"/>

            <PlainTextToolTip
                children={<button role="menuitem" className={MENU_ITEM} onClick={(e) => insertNewTask(e, false, true)}><Plus className="size-3.5"/> 新規行動ノード </button>}
                text="一回だけ実行できるノード"/>

            <PlainTextToolTip
                children={<button role="menuitem" className={MENU_ITEM} onClick={(e) => insertNewTask(e, true, true)}><Repeat className="size-3.5"/> 新規繰り返し行動ノード </button>}
                text="何回も実行できるノード"/>

            <PlainTextToolTip
                children={<button role="menuitem" className={MENU_ITEM} onClick={layoutNodes}><Wand2 className="size-3.5"/> グラフ整理 </button>}
                text="グラフのレイアウトを整理（保存されない）"/>

            {/* TEST FOR AGENT */}
            <Dialog>
                <DialogTrigger render={ <button role="menuitem" className={MENU_ITEM} title="JSONデータでノードとエッジを生成"> データ入力 </button> }/>
                <DialogContent>
                    <DialogHeader>
                    <DialogTitle> ノートとエッジのデータ張り付けてください </DialogTitle>
                    </DialogHeader>
                    <p>ノート</p>
                    <Textarea ref={nodesTextareaRef} className="max-h-50 resize-none"/>
                    <p>エッジ</p>
                    <Textarea ref={edgesTextareaRef} className="max-h-50 resize-none"/>
                    <DialogFooter className="sm:justify-start">
                        <DialogClose render={<Button type="button" onClick={() => insertByInput( nodesTextareaRef.current!.value, edgesTextareaRef.current!.value )}>確認</Button>} />
                        <DialogClose render={<Button type="button">取消</Button>} />
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <button role="menuitem" className={cn( MENU_ITEM, "text-destructive" )} onClick={askAssistant}> AIにツリーを提案してもらう </button>

        </div>
    )
}

export default FlowContextMenu
