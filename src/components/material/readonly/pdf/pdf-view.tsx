"use client"

import { useState, useRef, useEffect } from "react";
import PdfEditor, { PdfEditorHandle } from "@/components/material/readonly/pdf/pdf-editor";
import { cn } from "cn";
import { Download, Save } from "lucide-react";
import { toast } from "sonner";
import { MaterialTypeIcon } from "../../material-ui";
import { toolButtonClass, ViewerToolbar, ViewerViewport } from "../../viewer-parts";

const PdfView = ( { src, name, fill }: { src: string, name: string, fill?: boolean } ) => {

    const pdfEditorRef = useRef<PdfEditorHandle>(null);

    const [ isSaving, setIsSaving ] = useState(false);

    const [ savedOnce, setSavedOnce ] = useState(false);

    useEffect( () => {

        if( !savedOnce || isSaving ) return;

        toast.success("保存は成功しました。リフレッシュすると変更はまだ反映されていない可能性があるのでご了承ください。", { position: "top-left" })

    }, [ isSaving ])

    return (

        <>
            <ViewerToolbar icon={<MaterialTypeIcon type="readonlys"/>} name={name} end={
                <div className={cn( "flex items-center gap-[9px]", isSaving && 'pointer-events-none opacity-80' )}>

                    <button type="button" className={toolButtonClass} onClick={() => pdfEditorRef.current?.handleDownload()}> <Download className="size-5"/> ダウンロード </button>
                    <button type="button" className={cn( toolButtonClass, "bg-teal text-white hover:bg-teal hover:brightness-110" )}
                        onClick={ async () => {
                            await pdfEditorRef.current?.handleSave();
                            setSavedOnce(true);
                        }}> <Save className="size-5"/> 保存 </button>

                </div>
            }/>
            <ViewerViewport fill={fill}>
                <PdfEditor ref={pdfEditorRef} src={src} onSavingChange={setIsSaving} className="absolute inset-0"/>
            </ViewerViewport>
        </>

    )

}

export default PdfView
