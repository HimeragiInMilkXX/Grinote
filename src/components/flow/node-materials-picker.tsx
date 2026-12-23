"use client"

import { errorText } from "@/lib/errors/display";
import { getNodeLinks, listMaterialsForPicker, nodeExists, setNodeMaterialLinks } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import LinkedMaterialsList from "@/components/material/link/linked-materials-list"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { MaterialSummary, materialTypeCaptions } from "@/types/materials"
import { cn } from "@/lib/utils"
import { atom, useAtomValue, useSetAtom } from "jotai"
import { Check, Circle, Link2 } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

/** Bumped after the links of any node changed, so open panels reload their list. */
export const nodeMaterialsVersionAtom = atom( 0 );

type DialogProps = {

    project_id: string;
    node_id: string;
    /** name of the task, for the description */
    taskName?: string;
    open: boolean;
    onOpenChange: ( open: boolean ) => void;

}

/**
 * Figma `Dialog / Tree / NodeMaterialsPicker`: pick the materials to link to a tree node. The choice is local until
 * `リンクを保存` (one `setNodeMaterialLinks` call, independent of the tree's 保存). Unsaved nodes can't be linked.
 */
export const NodeMaterialsDialog = ( { project_id, node_id, taskName, open, onOpenChange }: DialogProps ) => {

    const bump = useSetAtom( nodeMaterialsVersionAtom );
    const [ all, setAll ] = useState<MaterialSummary[]>( [] );
    const [ chosen, setChosen ] = useState<Set<number>>( new Set() );
    const [ saved, setSaved ] = useState<boolean | null>( null );
    const [ query, setQuery ] = useState( "" );
    const [ busy, setBusy ] = useState( false );

    useEffect( () => {

        if( !open ) return;

        let cancelled = false;
        setQuery( "" );
        setSaved( null );

        ( async () => {

            try {

                const exists = await nodeExists( project_id, node_id );
                if( cancelled ) return;
                setSaved( exists );
                if( !exists ) return;

                const [ materials, linked ] = await Promise.all( [ listMaterialsForPicker( project_id ), getNodeLinks( project_id, node_id ) ] );
                if( cancelled ) return;
                setAll( materials );
                setChosen( new Set( linked.map( m => m.id ) ) );

            } catch( e ) {

                if( !cancelled ) { setSaved( false ); toast.error( errorText( e, "マテリアルの処理に失敗しました" ) ); }

            }

        } )();

        return () => { cancelled = true; };

    }, [ open, project_id, node_id ] );

    const toggle = ( id: number ) => setChosen( prev => { const next = new Set( prev ); if( next.has( id ) ) next.delete( id ); else next.add( id ); return next; } );

    const save = async () => {

        setBusy( true );

        try {

            await setNodeMaterialLinks( project_id, node_id, [ ...chosen ] );
            bump( v => v + 1 );
            onOpenChange( false );

        } catch( e ) {

            toast.error( errorText( e, "マテリアルの処理に失敗しました" ) );

        } finally {

            setBusy( false );

        }

    };

    const visible = query.trim() ? all.filter( m => m.name.toLowerCase().includes( query.trim().toLowerCase() ) ) : all;

    return (
        <Dialog open={open} onOpenChange={ o => { if( !busy ) onOpenChange( o ); } }>
            <DialogContent className="sm:max-w-lg">

                <DialogHeader>
                    <DialogTitle>マテリアルを紐づけ</DialogTitle>
                    <DialogDescription>{ taskName ? `「${taskName}」にリンクする資料を選んでください` : "リンクする資料を選んでください" }</DialogDescription>
                </DialogHeader>

                { saved === false
                    ? <p className="text-sm text-muted-foreground"> ツリー保存後にリンクできます </p>
                    : (
                        <>
                            <Input placeholder="キーワードで検索..." value={query} onChange={e => setQuery( e.target.value )} aria-label="マテリアルを検索"/>

                            <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto" aria-label="マテリアル">
                                { saved === null && <li className="p-2 text-sm text-muted-foreground"> 読み込み中… </li> }
                                { saved && visible.length === 0 && <li className="p-2 text-sm text-muted-foreground"> マテリアルがありません </li> }
                                { visible.map( m => {

                                    const on = chosen.has( m.id );

                                    return (
                                        <li key={m.id}>
                                            <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle( m.id )} disabled={busy}
                                                className={cn( "flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50", on ? "bg-panel text-teal" : "bg-selected/70 text-white hover:bg-selected" )}>
                                                { on ? <Check className="size-3.5 shrink-0"/> : <Circle className="size-3.5 shrink-0"/> }
                                                <span className="min-w-0 grow truncate">{ m.name }</span>
                                                <span className="shrink-0 text-xs opacity-70">（{ materialTypeCaptions[ m.type ] }）</span>
                                            </button>
                                        </li>
                                    );

                                } ) }
                            </ul>
                        </>
                    ) }

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange( false )} disabled={busy}>キャンセル</Button>
                    <Button onClick={save} disabled={busy || !saved}>{ busy ? "保存中…" : "リンクを保存" }</Button>
                </DialogFooter>

            </DialogContent>
        </Dialog>
    );

}

/**
 * Linked materials of a tree node (the row in the task panel). `編集` opens the picker dialog; the saved links
 * show as the usual list. Nodes that aren't saved yet can't be linked.
 */
const NodeMaterialsPicker = ( { project_id, node_id, taskName, editable = true, onLinkedCount }: { project_id: string, node_id: string, taskName?: string, editable?: boolean, onLinkedCount?: ( count: number | null ) => void } ) => {

    const version = useAtomValue( nodeMaterialsVersionAtom );
    const [ linked, setLinked ] = useState<MaterialSummary[]>( [] );
    const [ saved, setSaved ] = useState<boolean | null>( null );
    const [ open, setOpen ] = useState( false );

    const load = useCallback( async () => {

        const exists = await nodeExists( project_id, node_id );
        setSaved( exists );
        setLinked( exists ? await getNodeLinks( project_id, node_id ) : [] );

    }, [ project_id, node_id ] );

    useEffect( () => { load().catch( () => setSaved( false ) ) }, [ load, version ] );

    // the panel's chips show how many materials are linked
    useEffect( () => { onLinkedCount?.( saved ? linked.length : null ) }, [ saved, linked, onLinkedCount ] );

    return (
        <div className="flex flex-col items-end gap-1.5 text-right select-text">

            <div className="flex items-center gap-3">
                <h3 className="flex items-center gap-1.5 text-[clamp(.8rem,.83vw,1rem)] font-medium"> <Link2 size={14}/> 紐づけたマテリアル{ saved ? `（${linked.length}件）` : "" } </h3>
                { editable && saved && (
                    <Button type="button" variant="secondary" size="sm" className="h-7 rounded-none" onClick={() => setOpen( true )}> 選ぶ </Button>
                ) }
            </div>

            { saved === false
                ? <p className="text-xs text-muted-foreground"> ツリー保存後にリンクできます </p>
                : <div className="w-full text-left"><LinkedMaterialsList project_id={project_id} materials={linked} /></div> }

            <NodeMaterialsDialog project_id={project_id} node_id={node_id} taskName={taskName} open={open} onOpenChange={setOpen}/>

        </div>
    )

}

export default NodeMaterialsPicker
