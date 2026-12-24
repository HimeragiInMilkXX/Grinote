"use client"

import { errorText } from "@/lib/errors/display";
import { stripTrailingPeriods } from "@/lib/text/trailing-period"
import { type ProposeMaterialsToolPart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import { TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { Checkbox } from "@/components/ui/checkbox"
import { useAtom, useSetAtom } from "jotai"
import { materialListVersionAtom, materialProposalReviewedAtom } from "@/atoms/material_atoms"
import { applyMaterialProposal } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import { useState } from "react"
import { toast } from "sonner"
import { ExternalLink, Link2, Link2Off, Search } from "lucide-react"
import type { ProposeMaterialsOutput } from "@/tools/propose_materials"
import { ErrorTrace, PendingTrace } from "./schedule-parts"
import {
  TOOL_BTN_PRIMARY,
  TOOL_BTN_SECONDARY,
  TOOL_CARD,
  TOOL_CARD_MUTED,
  TOOL_CARD_ROW,
  TOOL_CARD_TITLE,
} from "@/components/assistant/card-styles"

type ItemKey = string

/** Review card: one checkbox per item; accepting writes the ticked items to the DB right away. */
function MaterialProposalCard({ toolCallId, output }: { toolCallId: string, output: ProposeMaterialsOutput }) {

  const [ reviewed, setReviewed ] = useAtom( materialProposalReviewedAtom )
  const bumpVersion = useSetAtom( materialListVersionAtom )

  const { ops, materialNames, nodeNames } = output

  const allKeys: ItemKey[] = [
    ...ops.create_external.map( ( _, i ) => `c${i}` ),
    ...ops.link.map( ( _, i ) => `l${i}` ),
    ...ops.unlink.map( ( _, i ) => `u${i}` ),
  ]

  const [ checked, setChecked ] = useState<Set<ItemKey>>( new Set( allKeys ) )
  const [ busy, setBusy ] = useState( false )

  if( reviewed.includes( toolCallId ) ) return null

  const dismiss = () => setReviewed( prev => prev.includes( toolCallId ) ? prev : [ ...prev, toolCallId ] )

  const toggle = ( key: ItemKey, value: boolean ) => setChecked( prev => {
    const next = new Set( prev )
    if( value ) next.add( key ); else next.delete( key )
    return next
  } )

  const accept = async () => {
    setBusy( true )
    try {
      const res = await applyMaterialProposal( output.project_id, {
        create_external: ops.create_external.filter( ( _, i ) => checked.has( `c${i}` ) ),
        link: ops.link.filter( ( _, i ) => checked.has( `l${i}` ) ),
        unlink: ops.unlink.filter( ( _, i ) => checked.has( `u${i}` ) ),
      } )
      toast.success( `適用しました（新規マテリアル ${res.created.length}件）` )
      bumpVersion( v => v + 1 )
      dismiss()
    } catch( e ) {
      toast.error( errorText( e, "マテリアルの提案を適用できませんでした" ) )
    } finally {
      setBusy( false )
    }
  }

  const nodeList = ( ids: string[] ) => ids.length ? ids.map( id => nodeNames[id] ?? id ).join( "、" ) : null

  const Row = ( { k, children }: { k: ItemKey, children: React.ReactNode } ) => (
    <label className={`${TOOL_CARD_ROW} cursor-pointer hover:bg-field/40`}>
      <Checkbox className="mt-0.5" checked={checked.has( k )} onCheckedChange={v => toggle( k, !!v )} />
      <div className="flex min-w-0 flex-col gap-0.5">{children}</div>
    </label>
  )

  return (
    <div className={`${TOOL_CARD} mt-2`}>
      <p className={TOOL_CARD_TITLE}>マテリアル提案</p>
      <p className={TOOL_CARD_MUTED}>{ stripTrailingPeriods( output.summary ) }</p>

      { ops.create_external.length > 0 && <p className="text-xs text-white/65">外部リンクとして追加</p> }
      { ops.create_external.map( ( c, i ) => (
        <Row key={`c${i}`} k={`c${i}`}>
          <span className="flex items-center gap-1.5"><ExternalLink size={12} className="shrink-0"/> { c.name }</span>
          <a href={c.url} target="_blank" rel="noopener noreferrer" className="truncate text-xs text-teal underline" onClick={e => e.stopPropagation()}>{ c.url }</a>
          { c.description && <span className="text-xs text-white/70">{ stripTrailingPeriods( c.description ) }</span> }
          { nodeList( c.node_ids ) && <span className="text-xs text-white/80">リンク先: { nodeList( c.node_ids ) }</span> }
        </Row>
      ) ) }

      { ops.link.length > 0 && <p className="text-xs text-white/65">リンクを追加</p> }
      { ops.link.map( ( l, i ) => (
        <Row key={`l${i}`} k={`l${i}`}>
          <span className="flex items-center gap-1.5"><Link2 size={12} className="shrink-0"/> { materialNames[l.material_id] ?? `#${l.material_id}` } → { nodeNames[l.node_id] ?? l.node_id }</span>
        </Row>
      ) ) }

      { ops.unlink.length > 0 && <p className="text-xs text-white/65">リンクを解除</p> }
      { ops.unlink.map( ( l, i ) => (
        <Row key={`u${i}`} k={`u${i}`}>
          <span className="flex items-center gap-1.5"><Link2Off size={12} className="shrink-0"/> { materialNames[l.material_id] ?? `#${l.material_id}` } ✕ { nodeNames[l.node_id] ?? l.node_id }</span>
        </Row>
      ) ) }

      { ops.suggestions.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-line pt-2">
          <p className="text-xs text-white/65">探してみるとよいもの（自動では作成されません）</p>
          { ops.suggestions.map( ( s, i ) => (
            <div key={i} className="flex flex-col gap-0.5 bg-selected p-2 text-[13px] leading-5">
              <span className="flex items-center gap-1.5"><Search size={12} className="shrink-0"/> { s.title }</span>
              { s.reason && <span className="text-xs text-white/70">{ stripTrailingPeriods( s.reason ) }</span> }
              { s.search_query && (
                <a className="text-xs text-teal underline" target="_blank" rel="noopener noreferrer"
                  href={`https://www.google.com/search?q=${encodeURIComponent( s.search_query )}`}>「{ s.search_query }」で検索</a>
              ) }
              { nodeList( s.node_ids ) && <span className="text-xs text-white/80">対象: { nodeList( s.node_ids ) }</span> }
            </div>
          ) ) }
        </div>
      ) }

      { output.warnings.length > 0 && <p className="text-xs text-warning">{ output.warnings.join( " " ) }</p> }

      <div className="flex justify-end gap-1.5">
        <button type="button" className={TOOL_BTN_SECONDARY} onClick={dismiss} disabled={busy}>
          { allKeys.length ? "却下" : "閉じる" }
        </button>
        { allKeys.length > 0 && (
          <button type="button" className={TOOL_BTN_PRIMARY} onClick={accept} disabled={busy || checked.size === 0}>
            選択した{ checked.size }件を適用
          </button>
        ) }
      </div>
    </div>
  )
}

export function ProposeMaterialsPart({
  part,
  isStreaming,
}: {
  part: ProposeMaterialsToolPart
  isStreaming: boolean
}) {

  if (part.state === "output-available") {
    const o = part.output
    return (
      <>
        <TraceLine className="font-medium text-teal">
          <TraceIcon>
            <StatusIcon />
          </TraceIcon>
          <TraceTitle>
            マテリアル提案（追加 {o.ops.create_external.length}・リンク {o.ops.link.length}・解除 {o.ops.unlink.length}・アイデア {o.ops.suggestions.length}）
          </TraceTitle>
        </TraceLine>
        {!isStreaming && <MaterialProposalCard toolCallId={part.toolCallId} output={o} />}
      </>
    )
  }

  if (part.state === "output-error") return <ErrorTrace title="マテリアル提案の作成に失敗しました" errorText={part.errorText} />

  return <PendingTrace isStreaming={isStreaming} running="マテリアル提案を作成中…" aborted="マテリアル提案の作成が中断されました" />
}
