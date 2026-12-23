'use client'

import { Material, MaterialArrangableColumns, MaterialFilterableColumns, MaterialPagination, MaterialType, materialTypeCaptions } from "@/types/materials"
import MaterialList, { MaterialArrange, MaterialListHeader } from "@/components/material/material-list";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { isLoadingAtom } from "@/components/miscellaneous/loading-overlay";
import { getMaterialsExistingFilterableColumnValues, getPinnedMaterials, getProjectMaterials } from "@/app/project/[projectId]/(ready)/materials/serverActions";
import { materialCreateQueueAtom, materialListVersionAtom, NEW_MATERIAL_TAB } from "@/atoms/material_atoms";
import { MATERIAL_PIN_LIMIT } from "@/lib/materials/config";
import { ChevronLeft, ChevronRight, Heart, Pin, RotateCcw, Search, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { MaterialPageHeader, MaterialPanel } from "./material-page-header";
import { labelText } from "./label-combobox";
import { ColorSwatch, colorText, MATERIAL_TYPE_META, MaterialTypeIcon } from "./material-ui";
import { currentMaterialTabAtom } from "./material-tabs";

const PAGE_SIZE = 10;

const ALL = "__all";
const UNCATEGORIZED = "__uncategorized";

type Filters = { type: string | null, color: string | null, label: string | null };

const NO_FILTERS: Filters = { type: null, color: null, label: null };

const COLUMN_CAPTION: Record<MaterialArrangableColumns, string> = { label: "ラベル", color: "カラー", type: "タイプ", created_at: "作成日", updated_at: "更新日" };

const isDateColumn = ( column: MaterialArrangableColumns ) => column === "created_at" || column === "updated_at";

const arrangeText = ( { column, direction }: MaterialArrange ) => `${COLUMN_CAPTION[ column ]} ・ ${ isDateColumn( column ) ? ( direction === "asc" ? "古い順" : "新しい順" ) : ( direction === "asc" ? "昇順" : "降順" ) }`;

const ARRANGE_OPTIONS: MaterialArrange[] = ( [ "label", "color", "type", "created_at", "updated_at" ] as const ).flatMap( column => [ { column, direction: "asc" as const }, { column, direction: "desc" as const } ] );

const arrangeKey = ( a: MaterialArrange ) => `${a.column}:${a.direction}`;

/** Figma `Filter / Type|Color|Label`: 52px control with the name of the filter and its value. */
const FilterSelect = ( { caption, value, onChange, children, items }: { caption: string, value: string | null, onChange: ( value: string | null ) => void, children: React.ReactNode, items: { value: string, label: string }[] } ) => (

    <Select items={[ { value: ALL, label: "すべて" }, ...items ]} value={value ?? ALL} onValueChange={v => onChange( v === ALL || v === null ? null : v )}>
        <SelectTrigger aria-label={`${caption}で絞り込む`} className="w-[clamp(7.5rem,12.2vw,14.7rem)] shrink-0 rounded-none border-0 bg-surface-control px-4 data-[size=default]:h-[52px] hover:brightness-110">
            <span className="flex min-w-0 items-center gap-3">
                <span className="shrink-0 text-[clamp(.8rem,.89vw,1.0625rem)] font-medium text-white">{ caption }</span>
                <SelectValue className="min-w-0 truncate text-[clamp(.9rem,.99vw,1.1875rem)] font-semibold text-white"/>
            </span>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} className="min-w-52">
            <SelectItem value={ALL}> すべて </SelectItem>
            {children}
        </SelectContent>
    </Select>

)

const MaterialListTab = ( { project_id, project_name }: { project_id: string, project_name: string }) => {

    const [ materialPagination, setMaterialPagination ] = useState<MaterialPagination>();
    const [ pinned, setPinned ] = useState<Material[]>( [] );
    const [ searchQuery, setSearchQuery ] = useState("");
    const [ page, setPage ] = useState( 1 );
    const [ favouriteOnly, setFavouriteOnly ] = useState( false );
    const [ isDragging, setIsDragging ] = useState( false );
    const [ filters, setFilters ] = useState<Filters>( NO_FILTERS );
    const [ arrange, setArrange ] = useState<MaterialArrange>( { column: "updated_at", direction: "desc" } );
    const [ existing, setExisting ] = useState<Record<MaterialFilterableColumns, string[]>>();
    const [ draft, setDraft ] = useState( "" );

    const setIsLoading = useSetAtom( isLoadingAtom );
    const setCreateQueue = useSetAtom( materialCreateQueueAtom );
    const setCurrentTab = useSetAtom( currentMaterialTabAtom );
    const version = useAtomValue( materialListVersionAtom );

    const queryRef = useRef( "" );

    const handleSearch = useCallback( async ( query: string = "", nextPage: number = 1 ) => {

        try {

            setIsLoading(true)

            // Arrange
            const orderList: Partial<Record<MaterialArrangableColumns, boolean>> = { [arrange.column]: arrange.direction === "asc" };

            // Filter
            const filterList: Partial<Record<MaterialFilterableColumns, string>> = {};

            if( filters.type !== null ) filterList.type = filters.type;
            if( filters.color !== null ) filterList.color = filters.color;
            if( filters.label !== null ) filterList.label = filters.label === UNCATEGORIZED ? "" : filters.label;

            const [ searchResult, pinnedResult ] = await Promise.all( [
                getProjectMaterials( project_id, query, nextPage, PAGE_SIZE, orderList, filterList, { favouriteOnly } ),
                getPinnedMaterials( project_id ),
            ] );

            setMaterialPagination( searchResult )
            setPinned( pinnedResult )
            setPage( nextPage )

        } finally {

            queryRef.current = query;
            setSearchQuery( query );
            setIsLoading(false)

        }

    }, [ project_id, setIsLoading, favouriteOnly, filters, arrange ])

    // Re-run the last search (keeps the current query and page) e.g. after editing/deleting a row
    const reloadList = useCallback( () => handleSearch( searchQuery, page ), [ handleSearch, searchQuery, page ] )

    // initial load + whenever a filter, the sort or the favourite filter changes (back to the first page)
    useEffect( () => {

        handleSearch( queryRef.current )

    }, [ handleSearch ])

    // reload when materials change elsewhere (favourite/pin/link/create/delete)
    useEffect( () => {

        if( version === 0 ) return;

        reloadList();

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ version ])

    // the values the filters can take
    useEffect( () => {

        getMaterialsExistingFilterableColumnValues( project_id ).then( setExisting ).catch( () => setExisting( undefined ) );

    }, [ project_id, version ])

    const submitSearch = () => { if( draft !== searchQuery ) handleSearch( draft ); };

    const sortBy = ( column: MaterialArrangableColumns ) => setArrange( a => a.column === column
        ? { column, direction: a.direction === "asc" ? "desc" : "asc" }
        : { column, direction: isDateColumn( column ) ? "desc" : "asc" } );

    const filtersActive = filters.type !== null || filters.color !== null || filters.label !== null || favouriteOnly || searchQuery !== "";

    const clearAll = () => {

        const changesList = filters.type !== null || filters.color !== null || filters.label !== null || favouriteOnly;

        setFilters( NO_FILTERS ); setFavouriteOnly( false ); setDraft( "" ); queryRef.current = "";

        // a changed filter reloads through the effect; clearing the search alone has to reload by itself
        if( !changesList ) handleSearch( "" );

    };

    // ---- drag & drop files to create materials ----
    const hasFiles = ( e: React.DragEvent ) => Array.from( e.dataTransfer.types ).includes( "Files" );

    const onDragOver = ( e: React.DragEvent ) => {
        if( !hasFiles( e ) ) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setIsDragging( true );
    }

    const onDragLeave = ( e: React.DragEvent ) => {
        // ignore leave events fired when moving between children
        if( e.currentTarget.contains( e.relatedTarget as Node | null ) ) return;
        setIsDragging( false );
    }

    const onDrop = ( e: React.DragEvent ) => {
        if( !hasFiles( e ) ) return;
        e.preventDefault();
        setIsDragging( false );
        const files = Array.from( e.dataTransfer.files );
        if( files.length > 0 ) { setCreateQueue( files ); setCurrentTab( NEW_MATERIAL_TAB ); }
    }

    const totalPages = materialPagination?.totalPages ?? 1;
    const rows = materialPagination?.materials ?? [];
    const total = ( materialPagination?.total ?? 0 ) + pinned.length;
    const nothing = materialPagination !== undefined && rows.length === 0 && pinned.length === 0;

    const typeItems = ( existing?.type ?? [] ).map( value => ( { value, label: materialTypeCaptions[ value as MaterialType ] ?? value } ) );
    const colorItems = ( existing?.color ?? [] ).map( value => ( { value, label: colorText( value ) } ) );
    const labelItems = ( existing?.label ?? [] ).map( value => ( { value: value === "" ? UNCATEGORIZED : value, label: labelText( value ) } ) );

    return (

        <MaterialPanel className="relative" onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>

            { isDragging && (
                <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 border-2 border-dashed border-teal bg-selected/80">
                    <Upload size={48} className="text-teal"/>
                    <p className="text-lg font-medium text-white"> ドロップしてマテリアルを作成 </p>
                </div>
            ) }

            <MaterialPageHeader projectName={project_name} title="資料一覧" end={
                <p className="flex h-[60px] shrink-0 items-center justify-end gap-2.5 font-medium whitespace-nowrap">
                    <span className="text-[clamp(1.75rem,1.98vw,2.375rem)] text-white tabular-nums">{ total }</span>
                    <span className="text-[clamp(.875rem,.89vw,1.0625rem)] text-muted-foreground">件の資料</span>
                </p>
            }/>

            <div className="flex min-h-0 flex-1 flex-col gap-[22px]">

                {/* Figma `Toolbar / FiltersAndSort` */}
                <div className="flex min-h-[52px] shrink-0 flex-wrap items-start justify-between gap-3">

                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">

                        <FilterSelect caption="タイプ" value={filters.type} onChange={type => setFilters( f => ( { ...f, type } ) )} items={typeItems}>
                            { typeItems.map( item => (
                                <SelectItem key={item.value} value={item.value}> <MaterialTypeIcon type={item.value as MaterialType} className="size-5"/> { item.label } </SelectItem>
                            ) ) }
                        </FilterSelect>

                        <FilterSelect caption="カラー" value={filters.color} onChange={color => setFilters( f => ( { ...f, color } ) )} items={colorItems}>
                            { colorItems.map( item => (
                                <SelectItem key={item.value} value={item.value}> <ColorSwatch color={item.value}/> { item.label } </SelectItem>
                            ) ) }
                        </FilterSelect>

                        <FilterSelect caption="ラベル" value={filters.label} onChange={label => setFilters( f => ( { ...f, label } ) )} items={labelItems}>
                            { labelItems.map( item => <SelectItem key={item.value} value={item.value}> { item.label } </SelectItem> ) }
                        </FilterSelect>

                        {/* Figma `Container / キーワードで検索...` */}
                        <div className="relative flex h-[52px] min-w-44 flex-1 basis-44 items-center gap-2.5 sm:max-w-[15.9rem] border-b border-[#6e4261] px-3 xl:px-4">
                            <button type="button" onClick={submitSearch} aria-label="検索" title="検索" className="cursor-pointer text-[#6e4261] outline-none hover:text-white focus-visible:text-white"><Search className="size-7"/></button>
                            <Input value={draft} onChange={e => setDraft( e.target.value )} placeholder="キーワードを入力…" aria-label="キーワードで検索"
                                onKeyDown={e => { if( e.key === "Enter" ) submitSearch(); }} onBlur={submitSearch}
                                className="h-full border-0 bg-transparent px-0 text-[16px] text-white placeholder:text-white/35 focus-visible:ring-0 md:text-[16px]"/>
                        </div>

                        <button type="button" aria-pressed={favouriteOnly} title="お気に入りのみ表示" aria-label="お気に入りのみ表示" onClick={() => setFavouriteOnly( f => !f )}
                            className={cn( "flex size-[52px] shrink-0 cursor-pointer items-center justify-center bg-surface-control outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring", favouriteOnly && "bg-surface-bookmark-active" )}>
                            <Heart className={cn( "size-6", favouriteOnly ? "fill-rose text-rose" : "text-white" )}/>
                        </button>

                    </div>

                    {/* Figma `Open sort menu`: the sort menu, 10 choices */}
                    <Select items={ARRANGE_OPTIONS.map( a => ( { value: arrangeKey( a ), label: arrangeText( a ) } ) )} value={arrangeKey( arrange )}
                        onValueChange={v => { const next = ARRANGE_OPTIONS.find( a => arrangeKey( a ) === v ); if( next ) setArrange( next ); }}>
                        <SelectTrigger aria-label="並べ替え" className="w-[clamp(8.5rem,9.2vw,11rem)] shrink-0 justify-center gap-[13px] rounded-none border-0 bg-teal px-0 text-[clamp(.95rem,1.04vw,1.25rem)] font-semibold text-white data-[size=default]:h-[52px] hover:brightness-110 [&_svg]:text-white">
                            並べ替え
                        </SelectTrigger>
                        <SelectContent align="end" alignItemWithTrigger={false} className="min-w-64">
                            { ARRANGE_OPTIONS.map( a => <SelectItem key={arrangeKey( a )} value={arrangeKey( a )}> { arrangeText( a ) } </SelectItem> ) }
                        </SelectContent>
                    </Select>

                </div>

                {/* Figma `Table / Materials` */}
                <div role="table" aria-label="資料一覧" className="flex min-h-0 flex-1 flex-col gap-1">

                    <MaterialListHeader arrange={arrange} onSort={sortBy}/>

                    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                        { pinned.length > 0 && (
                            <section className="flex flex-col gap-1.5">
                                <h2 className="flex items-center gap-1.5 text-[15px] font-medium text-muted-foreground"> <Pin size={14} className="rotate-45"/> ピン留め（{pinned.length}/{MATERIAL_PIN_LIMIT}） </h2>
                                <MaterialList materials={pinned} reloadList={reloadList}/>
                            </section>
                        ) }

                        <MaterialList materials={rows} reloadList={reloadList}/>

                        { nothing && (
                            <div className="flex min-h-[226px] flex-col items-center justify-center gap-3.5 bg-field px-6 text-center">
                                { filtersActive ? (
                                    <>
                                        <p className="text-[clamp(1.125rem,1.35vw,1.625rem)] font-medium text-white"> 条件に一致する資料がありません </p>
                                        <p className="text-[clamp(.9rem,.99vw,1.1875rem)] text-muted-foreground"> フィルターを変更するか、すべて解除してください </p>
                                    </>
                                ) : (
                                    <>
                                        <p className="text-[clamp(1.125rem,1.35vw,1.625rem)] font-medium text-white"> まだ資料がありません </p>
                                        <p className="text-[clamp(.9rem,.99vw,1.1875rem)] text-muted-foreground"> ファイルをドロップするか、「新しいマテリアル」から資料を追加できます </p>
                                    </>
                                ) }
                            </div>
                        ) }

                    </div>

                </div>

                {/* Figma `Status / MaterialSort` */}
                <div className="relative flex h-[34px] shrink-0 items-center justify-end gap-[14px] text-muted-foreground">

                    { filtersActive && (
                        <button type="button" onClick={clearAll} className="absolute left-0 flex cursor-pointer items-center gap-2.5 text-[16px] text-white outline-none hover:text-white focus-visible:text-white focus-visible:underline">
                            <RotateCcw size={18}/> すべての絞り込みを解除
                        </button>
                    ) }

                    { totalPages > 1 && (
                        <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-3 text-white">
                            <button type="button" aria-label="前のページ" disabled={page <= 1} onClick={() => handleSearch( searchQuery, page - 1 )} className="flex size-8 cursor-pointer items-center justify-center bg-transparent outline-none hover:bg-surface-control disabled:cursor-default disabled:opacity-40"> <ChevronLeft size={18}/> </button>
                            <span className="text-[15px] tabular-nums"> { page } / { totalPages } </span>
                            <button type="button" aria-label="次のページ" disabled={page >= totalPages} onClick={() => handleSearch( searchQuery, page + 1 )} className="flex size-8 cursor-pointer items-center justify-center bg-transparent outline-none hover:bg-surface-control disabled:cursor-default disabled:opacity-40"> <ChevronRight size={18}/> </button>
                        </div>
                    ) }

                    <p className="text-[16px]"> 並び順 </p>
                    <p className="text-[18px] font-medium"> { arrangeText( arrange ) } </p>

                </div>

            </div>

        </MaterialPanel>

    )

}

export default MaterialListTab
