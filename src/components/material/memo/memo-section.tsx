"use client"

import { errorText } from "@/lib/errors/display";
import { updateHTMLContent } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import RichTextEditor, { EditorRef } from "@/components/richTextEditor/RichTextEditor"
import { Button } from "@/components/ui/button"
import { Material } from "@/types/materials"
import { NotebookPen, Save } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { useMemoDraft } from "./use-memo-draft"
import { useUnsavedMemo } from "./use-unsaved-memo"
import { Spinner } from "@/components/ui/spinner"

/**
 * Memo editor shown under every non-memo material (its `content` column).
 * `fill`: fills its parent (a resizable panel) and the editor scrolls inside it; otherwise the editor is `heightClass` tall.
 */
const MemoSection = ( { material, heightClass = "h-[45vh]", fill = false }: { material: Material, heightClass?: string, fill?: boolean } ) => {

    const editorRef = useRef<EditorRef | null>( null );
    const [ saving, setSaving ] = useState( false );

    const { dirty, markDirty, markSaved } = useUnsavedMemo( material.id );

    useMemoDraft( material.id, editorRef );

    const save = async () => {

        if( !editorRef.current ) return;

        setSaving( true );

        try {
            await updateHTMLContent( material.project_id, material.id, editorRef.current.getHTML(), editorRef.current.getAllImageUrls() );
            markSaved();
            toast.success( "メモを保存しました" );
        } catch( e ) {
            toast.error( errorText( e, "メモを保存できませんでした" ) );
        } finally {
            setSaving( false );
        }

    }

    return (
        <section className={fill ? "flex flex-col gap-3 h-full min-h-0 pt-3" : "flex flex-col gap-3 border-t pt-6 mt-3"}>
            <div className="flex justify-between items-center px-3 gap-3">
                <h4 className="text-xl flex items-center gap-2"> <NotebookPen size={20}/> メモ </h4>
                <div className="flex items-center gap-3">
                    { dirty && <p className="text-sm text-red-600"> 保存されていない変更がある </p> }
                    <Button className="py-3 px-4.5 bg-blue-300 hover:bg-blue-400 flex items-center" onClick={save} disabled={saving}> { saving ? <>保存中… <Spinner/></> : <>保存 <Save/></> } </Button>
                </div>
            </div>
            <RichTextEditor ref={editorRef} material_id={material.id}
                heightClass={fill ? "flex-1 min-h-0" : heightClass} classes={fill ? "flex-1 min-h-0 flex flex-col" : ""} content={material.content ?? ""} onChange={markDirty}/>
        </section>
    )

}

export default MemoSection
