"use client"

import { errorText } from "@/lib/errors/display";
import { fetchPlayableMaterial, fetchReadonlyMaterial, getMaterial } from "@/app/project/[projectId]/(ready)/materials/serverActions";
import { supported_audio_format } from "@/lib/file-formats";
import { Material } from "@/types/materials";
import { Maximize2, PanelBottomOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { usePanelRef } from "react-resizable-panels";
import ExternalView from "./external/external-view";
import MaterialSplit from "./material-split";
import MaterialViewerHeader from "./material-viewer-header";
import MemoSection from "./memo/memo-section";
import MemoView from "./memo/memo-view";
import AudioView from "./playable/audio-view";
import VideoView from "./playable/video-view";
import ImageView from "./readonly/image-view";
import PdfView from "./readonly/pdf/pdf-view";

/**
 * Renders any material by type, with the shared header. Non-memo types get a resizable split:
 * the viewer above and the memo section below (the memo can be collapsed to enlarge the viewer).
 * `layoutId` is the localStorage key of the split; `memoHeightClass` sizes the editor of memo-only materials.
 */
const MaterialViewer = ( { project_id, material_id, memoHeightClass, layoutId = "material-viewer-split", className = "" }: { project_id: string, material_id: number, memoHeightClass?: string, layoutId?: string, className?: string } ) => {

    const [ material, setMaterial ] = useState<Material | null>( null );
    const [ media, setMedia ] = useState<{ url: string, ext: string | undefined } | null>( null );
    const [ error, setError ] = useState<string | null>( null );

    const memoRef = usePanelRef();
    const [ memoCollapsed, setMemoCollapsed ] = useState( false );

    useEffect( () => {

        let cancelled = false;

        setMaterial( null );
        setMedia( null );
        setError( null );

        getMaterial( project_id, material_id ).then( async res => {

            if( cancelled ) return;

            setMaterial( res );

            if( res.type === "readonlys" ) {
                const m = await fetchReadonlyMaterial( res );
                if( !cancelled ) setMedia( m );
            } else if( res.type === "playables" ) {
                const m = await fetchPlayableMaterial( res );
                if( !cancelled ) setMedia( m );
            }

        } ).catch( e => { if( !cancelled ) setError( errorText( e, "資料の読み込みに失敗しました" ) ) } );

        return () => { cancelled = true };

    }, [ project_id, material_id ] );

    if( error ) return <p className="p-6 text-red-500"> マテリアルを読み込めませんでした: { error } </p>;

    if( !material ) return <p className="p-6 text-muted-foreground"> 読み込み中… </p>;

    const memoToggle = material.type === "memos" ? null : (
        // Show the memo at its default 35% (expand() would restore only the min size after a reload)
        <button type="button" onClick={() => memoCollapsed ? memoRef.current?.resize( "35%" ) : memoRef.current?.collapse()}
            className="flex items-center gap-1 text-sm px-2 py-1 rounded hover:bg-muted cursor-pointer shrink-0"
            title={memoCollapsed ? "メモを表示する" : "メモを閉じてビューアを広げる"}>
            { memoCollapsed ? <><PanelBottomOpen size={16}/> メモを表示</> : <><Maximize2 size={16}/> ビューアを広げる</> }
        </button>
    );

    const title = <MaterialViewerHeader material={material} onChange={patch => setMaterial( m => m ? { ...m, ...patch } : m )} actions={memoToggle} />;

    let view: React.ReactNode = null;

    switch( material.type ) {

        case "memos": return <MemoView material={material} title={title} heightClass={memoHeightClass} />;

        case "externals": view = <ExternalView src={material.link} title={title} />; break;

        case "readonlys":
            if( media ) view = media.ext === "pdf" ? <PdfView src={media.url} title={title} /> : <ImageView src={media.url} title={title} />;
            break;

        case "playables":
            if( media ) view = supported_audio_format.includes( media.ext ?? "" ) ? <AudioView src={media.url} title={title} /> : <VideoView src={media.url} title={title} />;
            break;

    }

    return (
        <MaterialSplit layoutId={layoutId} memoRef={memoRef} onMemoCollapsedChange={setMemoCollapsed} className={className}
            view={view ?? <p className="p-6 text-muted-foreground"> 読み込み中… </p>}
            memo={<MemoSection material={material} fill />} />
    );

}

export default MaterialViewer
