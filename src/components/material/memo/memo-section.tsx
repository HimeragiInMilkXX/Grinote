"use client"

import { errorText } from "@/lib/errors/display";
import { updateHTMLContent } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import RichTextEditor, { EditorRef } from "@/components/richTextEditor/RichTextEditor"
import { Material } from "@/types/materials"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { useMemoDraft } from "./use-memo-draft"
import { useUnsavedMemo } from "./use-unsaved-memo"
import MemoToolbarEnd from "./memo-toolbar-end"
import { UnsavedMemoBanner } from "../material-banner"

/**
 * Memo block under every non-memo material (its `content` column), built like the memo of `Example / Materials / Memo`:
 * the formatting toolbar and a scrolling document. `fill`: fills its parent (the sheet's resizable panel).
 */
const MemoSection = ( { material, heightClass = "h-[clamp(320px,55dvh,595px)]", fill = false }: { material: Material, heightClass?: string, fill?: boolean } ) => {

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
        <section aria-label="メモ" className={fill ? "flex h-full min-h-0 flex-col gap-[18px] pt-3" : "flex shrink-0 flex-col gap-[18px]"}>
            { dirty && <UnsavedMemoBanner/> }
            <RichTextEditor ref={editorRef} material_id={material.id}
                heightClass={fill ? "flex-1 min-h-0" : heightClass} classes={fill ? "flex-1 min-h-0" : ""} content={material.content ?? ""} onChange={markDirty}
                toolbarEnd={<MemoToolbarEnd dirty={dirty} saving={saving} onSave={save}/>}/>
        </section>
    )

}

export default MemoSection
