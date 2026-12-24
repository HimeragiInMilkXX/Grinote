"use client"

import { type ProposeGoalTreeToolPart } from "@/tools"
import { Checkbox } from "@/components/ui/checkbox"
import { DiffCountBadges } from "@/components/flow/generated/change-format"
import { countOps, withoutOpsFor } from "@/lib/tree/tree-changes"
import { NO_AUTOFILL } from "@/lib/no-autofill"
import { useState } from "react"
import {
  STICKY_CARD_WRAP,
  TOOL_BTN_PRIMARY,
  TOOL_BTN_SECONDARY,
  TOOL_CARD,
  TOOL_CARD_MUTED,
  TOOL_CARD_ROW,
  TOOL_CARD_TITLE,
} from "./card-styles"

const ACTION_LABELS: Record<string, string> = {
  update: "内容の変更",
  move: "移動",
  delete: "削除",
  "add child": "子タスクの追加",
  "remove child": "子タスクの移動",
}

export function ProposalQuestionCard({
  part, onAccept, onReject, onRequestChanges
}: {
  part: ProposeGoalTreeToolPart
  /** Receives the ids of protected (progressed loop) nodes the user allowed. */
  onAccept: ( allowedProtectedIds: string[] ) => void,
  onReject: () => void,
  onRequestChanges: ( request: string ) => void,
}) {

  const output = part.state === "output-available" ? part.output : undefined
  const protectedNodes = output?.protectedNodes ?? []
  const warnings = output?.warnings ?? []

  const [ allowedIds, setAllowedIds ] = useState<string[]>([])
  const [ revision, setRevision ] = useState("")
  const [ notice, setNotice ] = useState<string | null>(null)

  const deniedIds = protectedNodes.map( p => p.id ).filter( id => !allowedIds.includes( id ) )
  const remainingOps = output?.ops ? countOps( withoutOpsFor( output.ops, deniedIds ) ) : 0
  const hasRevision = revision.trim().length > 0

  function handlePrimary() {
    if( hasRevision ) {
      setNotice( null )
      onRequestChanges( revision.trim() )
      return
    }
    if( remainingOps === 0 ) {
      setNotice( "許可されていない変更を除くと、適用できる変更がありません。許可するか、修正を依頼してください" )
      return
    }
    setNotice( null )
    onAccept( allowedIds )
  }

  return (
    <div className={STICKY_CARD_WRAP}>
      <div className={TOOL_CARD}>
        <p className={TOOL_CARD_TITLE}>この変更案でよろしいですか？</p>

        <div className="flex flex-col gap-1">
          { output?.goal && <p className={TOOL_CARD_MUTED}>{output.goal}</p> }
          { output?.diff && (
            <div className="flex flex-wrap items-center gap-2">
              <DiffCountBadges diff={output.diff}/>
            </div>
          ) }
          <p className={TOOL_CARD_MUTED}>ツリー編集画面で最終確認できます（変更を保存するまで反映されません）</p>
        </div>

        { protectedNodes.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs text-warning">進捗のある繰り返しタスクが含まれています。許可したものだけ変更されます</p>
            { protectedNodes.map( p => (
              <label key={p.id} className={`${TOOL_CARD_ROW} cursor-pointer hover:bg-field/40`}>
                <Checkbox
                  className="mt-0.5"
                  checked={allowedIds.includes( p.id )}
                  onCheckedChange={checked => setAllowedIds( prev => checked ? [ ...prev, p.id ] : prev.filter( id => id !== p.id ) )}
                />
                <span>
                  「{p.task_name}」（{p.repetitions_completed}/{p.repetitions_required} 回完了）の
                  { p.actions.map( a => ACTION_LABELS[a] ?? a ).join( "・" ) }を許可
                </span>
              </label>
            ) ) }
          </div>
        ) }

        { warnings.length > 0 && (
          <ul className="list-disc rounded bg-destructive/15 py-2 pr-3 pl-6 text-xs text-destructive">
            { warnings.map( w => <li key={w}>{w}</li> ) }
          </ul>
        ) }

        <input
          type="text"
          value={revision}
          onChange={e => setRevision( e.target.value )}
          onKeyDown={e => {
            if( e.key === "Enter" && !e.nativeEvent.isComposing && hasRevision ) {
              e.preventDefault()
              handlePrimary()
            }
          }}
          placeholder="修正してほしい内容を入力…"
          aria-label="修正してほしい内容"
          className="w-full bg-selected p-2 text-[13px] leading-5 text-white placeholder:text-white/60 outline-none focus-visible:ring-2 focus-visible:ring-teal"
          {...NO_AUTOFILL}
        />

        { notice && <p className="text-xs text-destructive" role="alert">{notice}</p> }

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <button type="button" className={TOOL_BTN_SECONDARY} onClick={onReject}>
            却下
          </button>
          <button type="button" className={TOOL_BTN_PRIMARY} onClick={handlePrimary}>
            { hasRevision ? "修正を依頼" : "プレビューして確認" }
          </button>
        </div>
      </div>
    </div>
  )
}
