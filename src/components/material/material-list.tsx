"use client"

import { Material, MaterialArrangableColumns } from "@/types/materials";
import MaterialRow from "./material-row";
import { cn } from "cn";
import { MATERIAL_COLUMNS } from "./material-ui";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

export type MaterialArrange = { column: MaterialArrangableColumns, direction: "asc" | "desc" };

const HEADERS: { key: MaterialArrangableColumns | null, caption: string, first?: boolean }[] = [

    { key: null, caption: "マテリアル名", first: true },
    { key: "label", caption: "ラベル" },
    { key: "color", caption: "カラー" },
    { key: "type", caption: "タイプ" },
    { key: "created_at", caption: "作成日" },
    { key: "updated_at", caption: "更新日" },

]

/** Figma `Table headers`: 48px bar; every column but the name sorts when clicked. */
export const MaterialListHeader = ( { arrange, onSort }: { arrange: MaterialArrange, onSort: ( column: MaterialArrangableColumns ) => void } ) => (

    <div role="row" className={cn( "grid h-12 shrink-0 bg-surface-selected", MATERIAL_COLUMNS )}>

        { HEADERS.map( ( { key, caption, first } ) => {

            const active = key !== null && arrange.column === key;
            const Icon = !active ? ArrowUpDown : arrange.direction === "asc" ? ArrowUp : ArrowDown;
            const content = <>
                <span className="truncate">{ caption }</span>
                { key && <Icon aria-hidden className={cn( "size-[18px] shrink-0", active ? "text-teal" : "text-muted-foreground" )}/> }
            </>;
            const cell = cn( "flex min-w-0 items-center gap-2.5 text-left text-[clamp(.875rem,.94vw,1.125rem)] leading-normal font-semibold text-white", first ? "pl-[18px]" : "pl-3" );

            return key
                ? <button key={caption} type="button" role="columnheader" onClick={() => onSort( key )} aria-sort={active ? ( arrange.direction === "asc" ? "ascending" : "descending" ) : "none"}
                    className={cn( cell, "cursor-pointer outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset" )}> { content } </button>
                : <div key={caption} role="columnheader" className={cell}> { content } </div>;

        } ) }

    </div>

)

/** The rows of one block of materials (Figma `Results`: 66px rows, 2px apart). */
const MaterialList = ( { className = '', materials, reloadList }: { materials: Material[], className?: string, reloadList: () => void } ) => (

    <div role="rowgroup" className={cn( "flex flex-col gap-0.5", className )}>
        { materials.map( mat => <MaterialRow material={mat} key={mat.id} reloadList={reloadList}/> ) }
    </div>

)

export default MaterialList
