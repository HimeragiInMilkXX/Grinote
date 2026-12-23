"use client"

import { useState, useRef, useImperativeHandle, RefObject, useEffect } from "react";
import {
    PDFViewer,
    PDFViewerRef,
    ExportPlugin,
} from '@embedpdf/react-pdf-viewer'
import { cn } from "cn";
import { uploadReadonlyMaterial } from "@/app/project/[projectId]/(ready)/materials/serverActions";

export type PdfEditorHandle = {

    handleDownload: () => void;
    handleSave: () => void;

}

type PdfEditorProps = {

    ref: RefObject<PdfEditorHandle | null>
    src: string,
    onSavingChange: ( isSaving: boolean ) => void,
    className?: string

}

const PdfEditor = ( { ref, src, className = "", onSavingChange }: PdfEditorProps ) => {

    const [ url, setUrl ] = useState<string | null>(src);
    const [ isSaving, setIsSaving ] = useState(false);

    const viewerRef = useRef<PDFViewerRef>(null);

    const getExportScope = async () => {

        const registry = await viewerRef.current?.registry;
        if( !registry ) return null;

        const exportPlugin = registry.getPlugin<ExportPlugin>('export')?.provides()

        if( exportPlugin ) return exportPlugin.forDocument(`2`);

        return null;

    }

    const handleDownload = async () => {

        const scope = await getExportScope()
        scope?.download()

    }

    const handleSave = async () => {

        setIsSaving(true)

        const scope = await getExportScope()

        if( !scope ) {

            setIsSaving(false)
            return;

        }

        try {

            const arrayBuffer = await scope.saveAsCopy().toPromise();

            const blob = new Blob( [ arrayBuffer ], { type: 'application/pdf' } );
            const file = new File( [ blob ], `2.pdf` )

            await uploadReadonlyMaterial( 2, file );

            setUrl(current => {
                if (!current) return current;

                const next = new URL(current);
                next.searchParams.set("cacheNonce", Date.now().toString());
                return next.toString();
            });

        } finally {

            setIsSaving(false)

        }

    }

    useEffect( () => {

        onSavingChange( isSaving )

    }, [isSaving]);

    useImperativeHandle( ref, () => ({

        handleDownload, handleSave

    }), [])

    return (

        <div className={cn( className, "overflow-auto max-w-full", isSaving && 'pointer-events-none opacity-70 cursor-not-allowed')}>

            {

                url &&
                    <PDFViewer
                        key={url}
                        ref={viewerRef}
                        config={{

                            i18n: { defaultLocale: "ja" },

                            // plum / teal like the rest of the app (Figma `PDF viewport`)
                            theme: {
                                preference: "dark",
                                dark: {
                                    background: { app: "#3c2033", surface: "#562f4a", surfaceAlt: "#3c2033", elevated: "#33152a", input: "#3c2033" },
                                    foreground: { primary: "#ffffff", secondary: "#e6d9e1", muted: "#cacaca" },
                                    border: { default: "#48223c", subtle: "#48223c", strong: "#895a7b" },
                                    accent: { primary: "#00bd9d", primaryHover: "#00a88b", primaryActive: "#00967c", primaryLight: "#00bd9d33", primaryForeground: "#33152a" },
                                    interactive: { hover: "#895a7b59", active: "#895a7b8f", selected: "#895a7b6b", focus: "#00bd9d", focusRing: "#00bd9d66" },
                                },
                            },

                            documentManager: {
                                initialDocuments: [
                                    {
                                        url,
                                        documentId: `2`,
                                    },
                                ],
                                },
                                export: {
                                    defaultFileName: `2.pdf`,
                            },
                        }}
                        className="w-full h-full"
                    />

            }

        </div>

    )

}

export default PdfEditor
