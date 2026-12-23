"use client"

import { errorText } from "@/lib/errors/display";
import { FilePlus2, Plus, Trash2, Upload } from "lucide-react"
import { Button } from "../../ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../ui/dialog"
import { cn } from "@/lib/utils"
import { RefObject, useEffect, useImperativeHandle, useRef, useState } from "react"
import MaterialCreateForm from "./material-create-form"
import { z } from "zod/v4"
import { listProjectNodes, saveMaterial, setMaterialNodeLinks } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { currentMaterialTabAtom, openedMaterialTabsAtom } from "../material-tabs"
import { materialBaseFields } from "../material-common-fields"
import { materialCreateQueueAtom, materialListVersionAtom, materialQueueCountAtom, NEW_MATERIAL_TAB } from "@/atoms/material_atoms"
import { detectMaterialType, fileBaseName } from "@/lib/materials/detect-type"
import { MaterialType, materialTypeCaptions } from "@/types/materials"
import { MaterialPageHeader, MaterialPanel } from "../material-page-header"
import { MATERIAL_TYPE_META } from "../material-ui"
import { PickerNode } from "@/lib/materials/node-order"
import { toast } from "sonner"
import { Input } from "../../ui/input"


export const materialCreateFormSchema = z.discriminatedUnion( "type", [

    // Readonlys -> File required, link disabled
    z.object({

        ...materialBaseFields,
        type: z.literal("readonlys"),
        file: z.file( "ファイルを選択してください" ),
        link: z.undefined()

    }),

    // playables -> file OR link
    z.object({

        ...materialBaseFields,
        type: z.literal("playables"),
        file: z.file().optional(),
        link: z.string().nonempty( "リンクを入力してください" ).optional(),

    }).refine(
        d => !!d.file !== !!d.link,
        { message: "メディアにはファイルかリンクかどちらか入れてください！", path: ["link"]}
    ),

    // memos -> no file, no link
    z.object({

        ...materialBaseFields,
        type: z.literal("memos"),
        file: z.undefined(),
        link: z.undefined()

    }),

    // externals -> link required, file disabled
    z.object({

        ...materialBaseFields,
        type: z.literal("externals"),
        link: z.string().nonempty( "リンクを入力してください" ),
        file: z.undefined()

    })

])

export type MaterialCreateFormInput = z.input<typeof materialCreateFormSchema>;
export type MaterialCreateFormOutput = z.output<typeof materialCreateFormSchema>;

type QueueStatus = "unchecked" | "checked" | "saving" | "done" | "error" | "rejected";

type QueueItem = {
    key: string;
    file?: File;
    detectedType: MaterialType | null;
    values: MaterialCreateFormInput;
    /** validated values, set once the user confirmed this item */
    output?: MaterialCreateFormOutput;
    node_ids: string[];
    status: QueueStatus;
    error?: string;
};

let keySeq = 0;
const nextKey = () => `q${ ++keySeq }`;

const itemFromFile = ( file: File ): QueueItem => {

    const detectedType = detectMaterialType( file );

    return {
        key: nextKey(),
        file,
        detectedType,
        values: { type: detectedType ?? "readonlys", name: fileBaseName( file.name ), color: "#000000", label: "", description: "", file, link: undefined } as MaterialCreateFormInput,
        node_ids: [],
        status: detectedType ? "unchecked" : "rejected",
        error: detectedType ? undefined : "対応していないファイル形式です（画像・PDF・音声・動画のみ）",
    };

}

const blankItem = (): QueueItem => ( {
    key: nextKey(),
    detectedType: null,
    values: { type: "memos", name: "", color: "#000000", label: "", description: "", file: undefined, link: undefined } as MaterialCreateFormInput,
    node_ids: [],
    status: "unchecked",
} );

/** Figma `Row / MaterialQueue` state marks: ○ 未確認, ✓ 確認済 / 完了, ··· 保存中, ! エラー, × 非対応 */
const STATUS: Record<QueueStatus, { mark: React.ReactNode, caption: string, tone: string }> = {
    unchecked: { mark: <span aria-hidden className="size-2.5 rounded-full border border-white/80"/>, caption: "未確認", tone: "text-white/70" },
    checked: { mark: "✓", caption: "確認済", tone: "text-teal" },
    saving: { mark: "···", caption: "保存中", tone: "text-white/70" },
    done: { mark: "✓", caption: "完了", tone: "text-teal" },
    error: { mark: "!", caption: "エラー", tone: "text-destructive" },
    rejected: { mark: "×", caption: "非対応", tone: "text-destructive" },
};

export type MaterialCreatePanelHandle = {

    /** items that would be lost when the page is closed (saved ones don't count) */
    pendingCount: () => number;
    isSaving: () => boolean;
    /** forget the whole queue */
    reset: () => void;

}

/** Figma `Footer / MaterialCreation`: what the four types are. */
const TypeHelp = ( { open, onOpenChange }: { open: boolean, onOpenChange: ( open: boolean ) => void } ) => (

    <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent showCloseButton={false} className="flex flex-col gap-2.5 border border-field bg-popover p-[18px] ring-0 sm:max-w-[520px]">
            <DialogHeader className="gap-2.5">
                <DialogTitle className="text-[22px] leading-[33px] font-bold"> マテリアルのタイプ </DialogTitle>
                <DialogDescription className="text-[15px] leading-[23px] font-normal text-white"> ファイルをドロップすると、拡張子から自動でタイプを選びます </DialogDescription>
            </DialogHeader>
            <ul className="flex flex-col gap-2.5">
                { ( [ "readonlys", "playables", "externals", "memos" ] as const ).map( t => {
                    const meta = MATERIAL_TYPE_META[ t ];
                    return (
                        <li key={t} className="flex items-center gap-3 rounded-[5px] bg-selected p-2.5">
                            <meta.icon aria-hidden className={cn( "size-6 shrink-0", meta.text )}/>
                            <span className="flex flex-col leading-normal"> <span className="text-[15px] font-medium text-white">{ materialTypeCaptions[ t ] }</span> <span className="text-[12px] text-white/60">{ meta.hint }</span> </span>
                        </li>
                    );
                } ) }
            </ul>
            <DialogFooter className="flex-row justify-end">
                <Button type="button" onClick={() => onOpenChange( false )} className="h-9 rounded-lg bg-teal px-2.5 text-[14px] font-semibold text-white hover:brightness-110"> 閉じる </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

)

/**
 * Figma `Page / Project / Materials / AddNewMaterial`: the new-material page. Dropped or chosen files (and blank memos / links) wait
 * in the queue on the left; the selected item's details are on the right, and nothing is saved before every item is confirmed.
 */
const MaterialCreatePanel = ( { ref, project_id, project_name }: { ref: RefObject<MaterialCreatePanelHandle | null>, project_id: string, project_name: string } ) => {

    const [ items, setItems ] = useState<QueueItem[]>( [] );
    const [ selectedKey, setSelectedKey ] = useState<string | null>( null );
    const [ nodes, setNodes ] = useState<PickerNode[]>( [] );
    const [ savingAll, setSavingAll ] = useState( false );
    const [ isDragging, setIsDragging ] = useState( false );
    const [ helpOpen, setHelpOpen ] = useState( false );
    const fileInputRef = useRef<HTMLInputElement>( null );

    const setOpenedTabs = useSetAtom(openedMaterialTabsAtom)
    const [ currentTab, setCurrentTab ] = useAtom(currentMaterialTabAtom);
    const bumpVersion = useSetAtom( materialListVersionAtom );
    const [ droppedFiles, setDroppedFiles ] = useAtom( materialCreateQueueAtom );
    const setQueueCount = useSetAtom( materialQueueCountAtom );
    const listVersion = useAtomValue( materialListVersionAtom );

    const active = currentTab === NEW_MATERIAL_TAB;

    const addFiles = ( files: File[] ) => {

        const newItems = files.map( itemFromFile );
        setItems( prev => [ ...prev, ...newItems ] );
        const firstUsable = newItems.find( i => i.status !== "rejected" );
        if( firstUsable ) setSelectedKey( k => k ?? firstUsable.key );

    }

    // files dropped on the material list land here
    useEffect( () => {

        if( !droppedFiles || droppedFiles.length === 0 ) return;

        addFiles( droppedFiles );
        setDroppedFiles( null );

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ droppedFiles ] );

    // the tasks to link to (read again each time the page is opened)
    useEffect( () => {

        if( !active ) return;

        listProjectNodes( project_id ).then( setNodes ).catch( () => setNodes( [] ) );

    }, [ active, project_id, listVersion ] );

    const updateItem = ( key: string, patch: Partial<QueueItem> ) => setItems( prev => prev.map( i => i.key === key ? { ...i, ...patch } : i ) );

    const removeItem = ( key: string ) => {
        setItems( prev => prev.filter( i => i.key !== key ) );
        if( selectedKey === key ) setSelectedKey( null );
    }

    const addBlank = () => {
        const item = blankItem();
        setItems( prev => [ ...prev, item ] );
        setSelectedKey( item.key );
    }

    const selected = items.find( i => i.key === selectedKey ) ?? null;

    const confirmItem = ( key: string, output: MaterialCreateFormOutput, node_ids: string[] ) => {

        // keep what the user typed so re-opening the item shows it
        const values = { ...output, link: output.link ?? undefined, file: output.file ?? undefined } as MaterialCreateFormInput;

        setItems( prev => {

            const updated = prev.map( i => i.key === key ? { ...i, output, values, node_ids, status: "checked" as QueueStatus, error: undefined } : i );
            const next = updated.find( i => i.status === "unchecked" || i.status === "error" );
            setSelectedKey( next?.key ?? key );
            return updated;

        } );

    }

    const pending = items.filter( i => i.status !== "done" && i.status !== "rejected" );
    const allChecked = pending.length > 0 && pending.every( i => i.status === "checked" );

    // the rail marks this page while it holds unsaved items
    useEffect( () => { setQueueCount( pending.length ); }, [ pending.length, setQueueCount ] );

    useImperativeHandle( ref, () => ( {
        pendingCount: () => pending.length,
        isSaving: () => savingAll,
        reset: () => { setItems( [] ); setSelectedKey( null ); },
    } ), [ pending.length, savingAll ] );

    const saveAll = async () => {

        setSavingAll( true );

        const created: { id: number, name: string, type: MaterialType }[] = [];
        let anyFailed = false;

        for( const item of items ) {

            if( item.status !== "checked" || !item.output ) continue;

            updateItem( item.key, { status: "saving" } );

            try {

                const material = await saveMaterial( project_id, item.output );

                if( item.node_ids.length > 0 ) await setMaterialNodeLinks( project_id, material.id, item.node_ids );

                created.push( { id: material.id, name: material.name, type: material.type } );
                updateItem( item.key, { status: "done" } );

            } catch( e ) {

                anyFailed = true;
                updateItem( item.key, { status: "error", error: errorText( e, "保存できませんでした" ) } );

            }

        }

        setSavingAll( false );
        bumpVersion( v => v + 1 );

        if( created.length > 0 ) toast.success( `${created.length}件のマテリアルを作成しました` );

        // the saved ones leave the queue; with nothing failed the page is done (unsupported files not removed by the user go too)
        setItems( prev => anyFailed ? prev.filter( i => i.status !== "done" ) : [] );

        if( created.length === 1 ) setOpenedTabs( ot => ot.some( t => t.id === created[0].id ) ? ot : [ ...ot, created[0] ] );

        if( created.length > 0 && !anyFailed ) {

            // a single new material opens straight away, several go back to the list
            setSelectedKey( null );
            setCurrentTab( created.length === 1 ? String( created[0].id ) : "list" );

        }

    }

    // drop more files directly onto the page
    const onDrop = ( e: React.DragEvent ) => {
        if( !Array.from( e.dataTransfer.types ).includes( "Files" ) ) return;
        e.preventDefault();
        setIsDragging( false );
        addFiles( Array.from( e.dataTransfer.files ) );
    }

    // one line under the queue that says what happens next (from the real state of the items)
    const failed = items.filter( i => i.status === "error" );
    const savedNames = items.filter( i => i.status === "done" ).map( i => i.values.name );
    const note: { text: string, error?: boolean } | null =
        failed.length > 0 ? { error: true, text: `${ savedNames.length > 0 ? `${savedNames.join( "・" )}は保存済みです。` : "" }${ failed.map( i => i.values.name || i.file?.name || "名前なし" ).join( "・" ) }を保存できませんでした。内容を確認して再試行してください` }
        : items.some( i => i.status === "rejected" ) ? { text: "各項目を確認してください。非対応の形式は画像・PDF・音声・動画以外です" }
        : pending.length > 0 && !allChecked ? { text: "全ての項目を確認すると保存できます" }
        : allChecked ? { text: pending.length === 1 ? "保存後は、新しく作成した資料のタブが開きます" : "保存後は資料一覧に戻ります" }
        : null;

    return (

        <MaterialPanel className="relative"
            onDragOver={e => { if( Array.from( e.dataTransfer.types ).includes( "Files" ) ) { e.preventDefault(); setIsDragging( true ); } }}
            onDragLeave={e => { if( !e.currentTarget.contains( e.relatedTarget as Node | null ) ) setIsDragging( false ); }}
            onDrop={onDrop}>

            { isDragging && (
                <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 border-2 border-dashed border-teal bg-selected/80">
                    <Upload size={48} className="text-teal"/>
                    <p className="text-lg font-medium text-white"> ドロップしてキューに追加 </p>
                </div>
            ) }

            <MaterialPageHeader projectName={project_name} title="新しいマテリアル"/>

            <div className="flex min-h-0 flex-1 flex-col gap-[18px]">

                {/* Figma `Toolbar / UploadInstructions` */}
                <div className="flex h-[54px] shrink-0 items-center gap-3.5 bg-surface-subtle pr-3.5 pl-4">
                    <Plus aria-hidden className="size-6 shrink-0 text-white"/>
                    <p className="min-w-0 truncate text-[clamp(.9rem,1.09vw,1.3125rem)] leading-normal font-medium text-white"> ファイルをドロップすると自動でタイプを判定します。各項目をクリックして詳細を確認してください </p>
                </div>

                <div className="flex min-h-0 flex-1 gap-[18px]">

                    {/* Figma `Panel / MaterialQueue` */}
                    <aside className="flex min-h-0 min-w-0 flex-[383] flex-col gap-[18px] bg-[#5c3751] px-[clamp(1rem,1.56vw,1.875rem)] py-[clamp(1rem,1.3vw,1.5625rem)]">

                        <div className="flex shrink-0 items-end justify-center gap-2.5">
                            <button type="button" onClick={() => fileInputRef.current?.click()} className="flex h-9 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 bg-dark text-[16px] leading-normal font-medium whitespace-nowrap text-white outline-none hover:brightness-125 focus-visible:ring-2 focus-visible:ring-ring"> <Upload className="size-5"/> ファイル </button>
                            <button type="button" onClick={addBlank} className="flex h-9 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 bg-dark text-[16px] leading-normal font-medium whitespace-nowrap text-white outline-none hover:brightness-125 focus-visible:ring-2 focus-visible:ring-ring"> <FilePlus2 className="size-5"/> メモ/リンク </button>
                            <Input ref={fileInputRef} type="file" multiple className="sr-only" tabIndex={-1} onChange={e => { addFiles( Array.from( e.target.files ?? [] ) ); e.target.value = ""; }} />
                        </div>

                        <ul aria-label="登録待ちのマテリアル" className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                            { items.length === 0 && <li className="p-3 text-center text-xs text-white/60"> ここにファイルをドロップ </li> }
                            { items.map( item => {

                                const st = STATUS[ item.status ];
                                const locked = item.status === "saving" || item.status === "done";

                                return (
                                    <li key={item.key}>
                                        <div role="button" tabIndex={0} aria-pressed={selectedKey === item.key}
                                            onClick={() => item.status !== "rejected" && item.status !== "done" && setSelectedKey( item.key )}
                                            onKeyDown={e => { if( e.key === "Enter" && item.status !== "rejected" && item.status !== "done" ) setSelectedKey( item.key ) }}
                                            className={cn( "flex h-[54px] items-center gap-2 overflow-hidden rounded-[3px] border border-transparent bg-dark p-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                                selectedKey === item.key && "border-teal",
                                                ( item.status === "rejected" || item.status === "done" ) ? "cursor-default" : "cursor-pointer" )}>
                                            <span aria-hidden className={cn( "flex w-5 shrink-0 items-center justify-center text-[14px] leading-[21px] font-bold", st.tone )}>{ st.mark }</span>
                                            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                                                <span className="truncate text-[13px] leading-5 font-semibold text-white"> { item.values.name || item.file?.name || "（名前なし）" } </span>
                                                <span className={cn( "truncate text-[12px] leading-[18px] font-medium", st.tone )}> { st.caption } </span>
                                            </div>
                                            { !locked && (
                                                <button type="button" title="削除" aria-label="キューから外す" onClick={e => { e.stopPropagation(); removeItem( item.key ); }} className="shrink-0 cursor-pointer text-destructive outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                                    <Trash2 size={18}/>
                                                </button>
                                            ) }
                                        </div>
                                    </li>
                                );

                            } ) }
                        </ul>

                        <div className="flex shrink-0 flex-col gap-2.5">
                            { note && <p className={cn( "text-[11px] leading-snug", note.error ? "text-destructive" : "text-white/80" )}> { note.text } </p> }
                            <button type="button" onClick={saveAll} disabled={!allChecked || savingAll} className={cn( "flex h-[29px] w-full cursor-pointer items-center justify-center text-[12px] leading-normal font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default", allChecked && !savingAll ? "bg-teal text-white hover:brightness-110" : "bg-dark text-white opacity-60" )}>
                                { savingAll ? "保存中…" : `全て保存（${pending.length}件）` }
                            </button>
                        </div>

                    </aside>

                    {/* Figma `Panel / MaterialDetails` */}
                    <section className="flex min-h-0 min-w-0 flex-[839] flex-col bg-[#5c3751] px-[clamp(1rem,1.56vw,1.875rem)] py-[clamp(1rem,1.3vw,1.5625rem)]">
                        { selected
                            ? <MaterialCreateForm
                                key={selected.key}
                                queuedFile={selected.file}
                                detectedType={selected.detectedType}
                                defaultValues={selected.values}
                                projectId={project_id}
                                nodes={nodes}
                                defaultNodeIds={selected.node_ids}
                                submitLabel={selected.status === "checked" ? "更新" : "確認して次へ"}
                                saveError={selected.status === "error" ? selected.error : undefined}
                                onSubmit={( data, node_ids ) => confirmItem( selected.key, data, node_ids )}
                            />
                            : <p className="m-auto p-6 text-center text-sm text-white/60"> 左の項目を選んで詳細を入力してください </p> }
                    </section>

                </div>

                {/* Figma `Footer / MaterialCreation` */}
                <div className="flex h-[34px] shrink-0 items-center justify-end">
                    <button type="button" onClick={() => setHelpOpen( true )} className="cursor-pointer text-[clamp(.875rem,.94vw,1.125rem)] leading-normal font-medium whitespace-nowrap text-white underline underline-offset-2 outline-none hover:text-white focus-visible:text-white"> こちらをクリックしてタイプについて読んでください </button>
                </div>

            </div>

            <TypeHelp open={helpOpen} onOpenChange={setHelpOpen}/>

        </MaterialPanel>

    )
}

export default MaterialCreatePanel
