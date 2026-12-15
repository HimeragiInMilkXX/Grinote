"use client"

import { errorText } from "@/lib/errors/display";
import { type ProposeProjectSettingsToolPart } from "@/tools"
import type { ProposeProjectSettingsOutput } from "@/tools/propose_project_settings"
import { StatusIcon } from "@/components/assistant/status-icon"
import { TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { useAtom } from "jotai"
import { atom } from "jotai"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowRight } from "lucide-react"
import Link from "next/link"
import { applyProjectSettingsProposal } from "@/app/project/[projectId]/(ready)/settings/serverActions"
import type { SettingsProposalField } from "@/lib/projects/settings-proposal"
import { ErrorTrace, PendingTrace } from "./schedule-parts"

/** toolCallIds of settings proposal cards the user applied or dismissed. */
export const settingsProposalReviewedAtom = atom<string[]>( [] )

/** Review card: one checkbox per changed setting; applying saves the ticked ones (same rules as the settings page). */
function SettingsProposalCard({ toolCallId, output }: { toolCallId: string, output: ProposeProjectSettingsOutput }) {

  const router = useRouter()
  const [ reviewed, setReviewed ] = useAtom( settingsProposalReviewedAtom )
  const [ checked, setChecked ] = useState<Set<SettingsProposalField>>( new Set( output.changes.map( c => c.field ) ) )
  const [ busy, setBusy ] = useState( false )
  const [ problems, setProblems ] = useState<string[]>( [] )

  if( reviewed.includes( toolCallId ) ) return null

  const dismiss = () => setReviewed( prev => prev.includes( toolCallId ) ? prev : [ ...prev, toolCallId ] )

  const toggle = ( field: SettingsProposalField, value: boolean ) => setChecked( prev => {
    const next = new Set( prev )
    if( value ) next.add( field ); else next.delete( field )
    return next
  } )

  const accept = async () => {
    setBusy( true )
    setProblems( [] )
    try {
      const res = await applyProjectSettingsProposal( output.project_id, output.proposal, [ ...checked ] )
      if( !res.ok ) {
        toast.error( res.message )
        setProblems( Object.values( res.errors ?? {} ).filter( ( m ): m is string => !!m ) )
        return
      }
      toast.success( "プロジェクト設定を更新しました" )
      dismiss()
      router.refresh()
    } catch( e ) {
      toast.error( errorText( e, "設定を更新できませんでした" ) )
    } finally {
      setBusy( false )
    }
  }

  return (
    <div className="mt-2 flex flex-col gap-2 rounded-lg border bg-background p-3">
      <p className="text-sm font-medium"> 設定の変更案 </p>
      <p className="text-xs text-muted-foreground"> { output.reason } </p>

      { output.changes.map( c => (
        <label key={c.field} className="flex items-start gap-2 py-1 text-sm cursor-pointer">
          <Checkbox className="mt-0.5" checked={checked.has( c.field )} onCheckedChange={v => toggle( c.field, !!v )} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">{ c.label }</span>
            <span className="flex flex-wrap items-center gap-1 break-all">{ c.before } <ArrowRight size={12} className="shrink-0"/> <b>{ c.after }</b></span>
          </div>
        </label>
      ) ) }

      { problems.length > 0 && (
        <ul className="flex flex-col gap-0.5 rounded bg-destructive/10 p-2 text-xs text-destructive" role="alert">
          { problems.map( p => <li key={p}>{ p }</li> ) }
        </ul>
      ) }

      <div className="flex items-center justify-end gap-2">
        <Link href={`/project/${output.project_id}/settings`} className="mr-auto text-xs text-muted-foreground underline"> 設定を開く </Link>
        <Button variant="outline" size="sm" onClick={dismiss} disabled={busy}> 却下 </Button>
        <Button size="sm" onClick={accept} disabled={busy || checked.size === 0}> 選択した{ checked.size }件を適用 </Button>
      </div>
    </div>
  )
}

export function ProposeProjectSettingsPart({ part, isStreaming }: { part: ProposeProjectSettingsToolPart, isStreaming: boolean }) {

  if (part.state === "output-available") {
    return (
      <>
        <TraceLine>
          <TraceIcon>
            <StatusIcon />
          </TraceIcon>
          <TraceTitle>プロジェクト設定の提案（{part.output.changes.length}項目）</TraceTitle>
        </TraceLine>
        {!isStreaming && <SettingsProposalCard toolCallId={part.toolCallId} output={part.output} />}
      </>
    )
  }

  if (part.state === "output-error") return <ErrorTrace title="設定の提案を作成できませんでした" errorText={part.errorText} />

  return <PendingTrace isStreaming={isStreaming} running="設定の提案を作成中..." aborted="設定の提案の作成が中断されました" />
}
