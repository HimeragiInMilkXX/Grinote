"use client"

import { errorText } from "@/lib/errors/display";
import { fetchPlayableMaterial, fetchReadonlyMaterial, getMaterial } from "@/app/project/[projectId]/(ready)/materials/serverActions";
import { supported_audio_format } from "@/lib/file-formats";
import { Material } from "@/types/materials";
import { Maximize2, PanelBottomOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { usePanelRef } from "react-resizable-panels";
import { useSetAtom } from "jotai";
import ExternalView from "./external/external-view";
import MaterialSplit from "./material-split";
import MaterialViewerHeader, { LinkedTaskChips, MaterialHeaderTools } from "./material-viewer-header";
import { MaterialPageHeader, MaterialPanel } from "./material-page-header";
import MemoSection from "./memo/memo-section";
import MemoView from "./memo/memo-view";
import AudioView from "./playable/audio-view";
import VideoView from "./playable/video-view";
import ImageView from "./readonly/image-view";
import PdfView from "./readonly/pdf/pdf-view";
import { formatMaterialDate, MaterialTypeBadge } from "./material-ui";
import { ViewerFileDetails } from "./viewer-parts";
import { openedMaterialTabsAtom } from "./material-tabs";

type Media = { url: string, ext: string | undefined };

/** Figma `File details`, left side: the format and what you can do with it. */
const formatText = ( material: Material, media: Media | null ) => {

    switch( material.type ) {
        case "memos": return "HTML　・　リッチテキスト";
        case "externals": return "Web　・　サイトプレビュー";
        case "readonlys": return `${ media?.ext === "pdf" ? "PDF" : "画像" }　・　閲覧のみ`;
        case "playables": return supported_audio_format.includes( media?.ext ?? "" ) ? "オーディオ" : "動画";
    }

}

/**
 * Renders any material by type.
 * `page` (the material tabs, Figma `Page / Project / Materials / Readonly…`): the header with the type badge, the viewer, its file
 * details, and under every non-memo material the memo block; the whole tab scrolls.
 * `sheet` (linked-material sheets): the compact header, and a resizable split of viewer and memo (the memo can be collapsed).
 * `layoutId` is the localStorage key of the split; `memoHeightClass` sizes the editor of memo-only materials in a sheet.
 */
const MaterialViewer = ( { project_id, project_name, material_id, memoHeightClass, layout = "sheet", layoutId = "material-viewer-split", className = "" }: { project_id: string, project_name?: string, material_id: number, memoHeightClass?: string, layout?: "page" | "sheet", layoutId?: string, className?: string } ) => {

    const [ material, setMaterial ] = useState<Material | null>( null );
    const [ media, setMedia ] = useState<Media | null>( null );
    const [ error, setError ] = useState<string | null>( null );

    const setOpenedTabs = useSetAtom( openedMaterialTabsAtom );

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

            // the rail shows the type of every open material
            setOpenedTabs( ot => ot.map( t => t.id === res.id && ( t.type !== res.type || t.name !== res.name ) ? { ...t, type: res.type, name: res.name } : t ) );

            if( res.type === "readonlys" ) {
                const m = await fetchReadonlyMaterial( res );
                if( !cancelled ) setMedia( m );
            } else if( res.type === "playables" ) {
                const m = await fetchPlayableMaterial( res );
                if( !cancelled ) setMedia( m );
            }

        } ).catch( e => { if( !cancelled ) setError( errorText( e, "資料の読み込みに失敗しました" ) ) } );

        return () => { cancelled = true };

    }, [ project_id, material_id, setOpenedTabs ] );

    const page = layout === "page";

    const wait = ( text: React.ReactNode, tone = "text-muted-foreground" ) => page
        ? <MaterialPanel><p className={`p-6 ${tone}`}>{ text }</p></MaterialPanel>
        : <p className={`p-6 ${tone}`}>{ text }</p>;

    if( error ) return wait( <>マテリアルを読み込めませんでした: { error }</>, "text-destructive" );

    if( !material ) return wait( "読み込み中…" );

    // the toolbar of every viewer names the file it shows
    const fileName = media?.ext ? `${material.name}.${media.ext}` : material.name;
    const fill = !page;

    let view: React.ReactNode = null;

    switch( material.type ) {

        case "externals": view = <ExternalView src={material.link} fill={fill} />; break;

        case "readonlys":
            if( media ) view = media.ext === "pdf" ? <PdfView src={media.url} name={fileName} fill={fill} /> : <ImageView src={media.url} name={fileName} fill={fill} />;
            break;

        case "playables":
            if( media ) view = supported_audio_format.includes( media.ext ?? "" ) ? <AudioView src={media.url} name={fileName} fill={fill} /> : <VideoView src={media.url} name={fileName} fill={fill} />;
            break;

    }

    const onChange = ( patch: Partial<Material> ) => setMaterial( m => m ? { ...m, ...patch } : m );

    if( page ) return (

        <MaterialPanel>

            <MaterialPageHeader projectName={project_name ?? ""} title={material.name}
                end={
                    <div className="flex shrink-0 items-center gap-4">
                        <MaterialHeaderTools material={material} onChange={onChange}/>
                        <MaterialTypeBadge type={material.type}/>
                    </div>
                }/>

            {/* the whole tab scrolls: viewer, its details, then the memo block */}
            <div className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                { material.type === "memos"
                    ? <MemoView material={material} />
                    : ( view ?? <p className="p-6 text-muted-foreground"> 読み込み中… </p> ) }

                <ViewerFileDetails left={formatText( material, media )} center={<LinkedTaskChips material={material} className="flex-nowrap overflow-hidden"/>} right={`更新日　${formatMaterialDate( material.updated_at )}`}/>

                { material.type !== "memos" && <MemoSection material={material} /> }

            </div>

        </MaterialPanel>

    );

    // sheet
    const memoToggle = material.type === "memos" ? null : (
        // Show the memo at its default 35% (expand() would restore only the min size after a reload)
        <button type="button" onClick={() => memoCollapsed ? memoRef.current?.resize( "35%" ) : memoRef.current?.collapse()}
            className="flex shrink-0 cursor-pointer items-center gap-1 rounded px-2 py-1 text-sm text-white outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring"
            title={memoCollapsed ? "メモを表示する" : "メモを閉じてビューアを広げる"}>
            { memoCollapsed ? <><PanelBottomOpen size={16}/> メモを表示</> : <><Maximize2 size={16}/> ビューアを広げる</> }
        </button>
    );

    const header = <MaterialViewerHeader material={material} onChange={onChange} actions={memoToggle} />;

    if( material.type === "memos" ) return <div className={`flex min-h-0 flex-col ${className}`}>{ header }<MemoView material={material} heightClass={memoHeightClass} /></div>;

    return (
        <MaterialSplit layoutId={layoutId} memoRef={memoRef} onMemoCollapsedChange={setMemoCollapsed} className={className}
            view={<>{ header }{ view ?? <p className="p-6 text-muted-foreground"> 読み込み中… </p> }</>}
            memo={<MemoSection material={material} fill />} />
    );

}

export default MaterialViewer
