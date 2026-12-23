"use client"

import { errorText } from "@/lib/errors/display";
import { cn } from "cn"
import { Material } from "@/types/materials"
import { updateHTMLContent } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import RichTextEditor, { EditorRef } from "@/components/richTextEditor/RichTextEditor"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { useMemoDraft } from "./use-memo-draft"
import { useUnsavedMemo } from "./use-unsaved-memo"
import MemoToolbarEnd from "./memo-toolbar-end"
import { UnsavedMemoBanner } from "../material-banner"

/** Figma `Content / Memo`: the formatting toolbar and the editable document (the save button sits at the end of the toolbar). */
const MemoView = ( { className = "", material, heightClass = "h-[clamp(320px,55dvh,595px)]" }: { className?: string, material: Material, heightClass?: string } ) => {

    const editorRef = useRef<EditorRef | null>(null);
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

        <div className={cn( "flex shrink-0 flex-col gap-[18px]", className )}>
            { dirty && <UnsavedMemoBanner/> }
            <RichTextEditor ref={editorRef} material_id={material.id} heightClass={heightClass} content={material.content ?? ""} onChange={markDirty}
                toolbarEnd={<MemoToolbarEnd dirty={dirty} saving={saving} onSave={save}/>}/>
        </div>

    )

}

export default MemoView
