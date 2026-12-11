"use client"

import { assistantPageContextAtom } from "@/atoms/assistant_page_context_atom"
import { useSetAtom } from "jotai"
import { Paperclip } from "lucide-react"
import { useEffect } from "react"

/**
 * The right column of a 単発タスク on the on-air page (there are no linked materials) and the
 * assistant's page context: it has no node id, so the assistant gets the task's name instead.
 */
const OnAirSpontaneousPanel = ( { name, description }: { name: string, description: string | null } ) => {

    const setPageContext = useSetAtom( assistantPageContextAtom );

    useEffect( () => {

        setPageContext( { page: "onair", spontaneous: { task_name: name, ...( description ? { description } : {} ) } } );

        return () => setPageContext( { page: "other" } );

    }, [ name, description, setPageContext ] );

    return (
        <section className="flex flex-col gap-2 rounded-2xl border bg-card p-4">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold"><Paperclip size={16}/> マテリアル</h2>
            <p className="text-xs text-muted-foreground">単発タスクはツリーにないため、マテリアルはリンクされていません。マテリアル画面の資料は、タイマーを止めずに見られます。</p>
        </section>
    )

}

export default OnAirSpontaneousPanel
