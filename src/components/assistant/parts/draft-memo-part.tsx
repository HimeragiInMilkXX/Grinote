"use client"

import { errorText } from "@/lib/errors/display";
import { remarkStripTrailingPeriods } from "@/lib/text/trailing-period"
import { type DraftMemoToolPart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import { TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { useAtom, useSetAtom } from "jotai"
import { materialListVersionAtom, materialProposalReviewedAtom, memoDraftRequestAtom } from "@/atoms/material_atoms"
import { currentMaterialTabAtom, openedMaterialTabsAtom } from "@/components/material/material-tabs"
import { saveMaterial } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import type { DraftMemoOutput } from "@/tools/draft_memo"
import { assistantDrawerOpenAtom } from "@/components/assistant/assistant-drawer"
import { ErrorTrace, PendingTrace } from "./schedule-parts"
import {
  TOOL_BTN_PRIMARY,
  TOOL_BTN_SECONDARY,
  TOOL_CARD,
  TOOL_CARD_MUTED,
  TOOL_CARD_TITLE,
} from "@/components/assistant/card-styles"

/** Preview + insert buttons. Inserting puts the HTML into the memo editor unsaved; the user saves it there. */
function MemoDraftCard({ toolCallId, output, markdown }: { toolCallId: string, output: DraftMemoOutput, markdown: string }) {

  // the reviewed list is shared with material proposals (toolCallIds are unique)
  const [ reviewed, setReviewed ] = useAtom( materialProposalReviewedAtom )
  const setDraftRequest = useSetAtom( memoDraftRequestAtom )
  const setOpenedTabs = useSetAtom( openedMaterialTabsAtom )
  const setCurrentTab = useSetAtom( currentMaterialTabAtom )
  const bumpVersion = useSetAtom( materialListVersionAtom )
  const setDrawerOpen = useSetAtom( assistantDrawerOpenAtom )
  const router = useRouter()
  const [ busy, setBusy ] = useState( false )

  if( reviewed.includes( toolCallId ) ) return null

  const dismiss = () => setReviewed( prev => prev.includes( toolCallId ) ? prev : [ ...prev, toolCallId ] )

  const openTab = ( id: number, name: string ) => {
    setOpenedTabs( ot => ot.some( t => t.id === id ) ? ot : [ ...ot, { id, name } ] )
    setCurrentTab( String( id ) )
    // close the drawer so the editor with the inserted draft is visible
    setDrawerOpen( false )
    router.push( `/project/${output.project_id}/materials` )
  }

  const insert = ( mode: "replace" | "append" ) => {
    if( output.material_id === null ) return
    setDraftRequest( { material_id: output.material_id, html: output.html, mode } )
    openTab( output.material_id, output.material_name ?? "" )
    dismiss()
  }

  const createNew = async () => {
    setBusy( true )
    try {
      const material = await saveMaterial( output.project_id,
        { type: "memos", name: output.title, label: "", color: "#000000", description: "", file: undefined, link: undefined },
        { content: output.html } )
      bumpVersion( v => v + 1 )
      toast.success( `メモ「${material.name}」を作成しました` )
      openTab( material.id, material.name )
      dismiss()
    } catch( e ) {
      toast.error( errorText( e, "メモを作成できませんでした" ) )
    } finally {
      setBusy( false )
    }
  }

  return (
    <div className={`${TOOL_CARD} mt-2`}>
      <p className={TOOL_CARD_TITLE}>
        メモ下書き「{ output.title }」
        { output.material_name && <span className="text-xs font-normal text-white/75"> → { output.material_name }</span> }
      </p>
      <p className={TOOL_CARD_MUTED}>挿入してもまだ保存されません。エディタで確認して保存してください</p>
      <div className="typeset typeset-docs max-h-72 overflow-y-auto bg-selected p-2.5 text-sm leading-[21px] text-white">
        <ReactMarkdown remarkPlugins={[remarkGfm, remarkStripTrailingPeriods]}>{ markdown }</ReactMarkdown>
      </div>
      <div className="flex flex-col gap-1.5">
        <button type="button" className={`${TOOL_BTN_SECONDARY} self-start`} onClick={createNew} disabled={busy}>
          新規メモとして作成
        </button>
        <div className="flex flex-wrap justify-end gap-1.5">
          <button type="button" className={TOOL_BTN_SECONDARY} onClick={dismiss} disabled={busy}>却下</button>
          { output.material_id !== null && <>
            <button type="button" className={TOOL_BTN_SECONDARY} onClick={() => insert( "replace" )} disabled={busy}>置換で挿入</button>
            <button type="button" className={TOOL_BTN_PRIMARY} onClick={() => insert( "append" )} disabled={busy}>追記で挿入</button>
          </> }
        </div>
      </div>
    </div>
  )
}

export function DraftMemoPart({
  part,
  isStreaming,
}: {
  part: DraftMemoToolPart
  isStreaming: boolean
}) {

  if (part.state === "output-available") {
    return (
      <>
        <TraceLine className="font-medium text-teal">
          <TraceIcon>
            <StatusIcon />
          </TraceIcon>
          <TraceTitle>メモ下書き「{part.output.title}」を作成しました</TraceTitle>
        </TraceLine>
        {!isStreaming && <MemoDraftCard toolCallId={part.toolCallId} output={part.output} markdown={part.input.markdown} />}
      </>
    )
  }

  if (part.state === "output-error") return <ErrorTrace title="メモ下書きの作成に失敗しました" errorText={part.errorText} />

  return <PendingTrace isStreaming={isStreaming} running="メモを書いています…" aborted="メモ下書きの作成が中断されました" />
}
