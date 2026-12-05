"use client"

import { type InspectMaterialFileToolPart, type RequestMaterialUploadToolPart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { ErrorTrace, PendingTrace } from "./schedule-parts"

const KIND_LABEL = { image: "画像", pdf: "PDF", audio: "音声", video: "動画" } as const

/** Trace line for inspect_material_file (the findings are collapsible). */
export function InspectMaterialFilePart({ part, isStreaming }: { part: InspectMaterialFileToolPart, isStreaming: boolean }) {

  const target = `マテリアル #${part.input?.material_id ?? "?"}`

  if (part.state === "output-available") {
    return (
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine>
            <TraceIcon>
              <StatusIcon />
            </TraceIcon>
            <TraceTitle>「{part.output.name}」の{KIND_LABEL[part.output.kind]}の中身を確認しました</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <p className="whitespace-pre-wrap text-xs">{part.output.findings}</p>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    )
  }

  if (part.state === "output-error") return <ErrorTrace title={`${target}のファイルを読み取れませんでした`} errorText={part.errorText} />

  return <PendingTrace isStreaming={isStreaming} running={`${target}のファイルを確認中...（少し時間がかかります）`} aborted={`${target}のファイルの確認が中断されました`} />
}

/** Trace line once the upload card was answered (the open card itself is UploadRequestCard). */
export function RequestMaterialUploadPart({ part }: { part: RequestMaterialUploadToolPart }) {

  if (part.state !== "output-available") return null

  return (
    <TraceLine>
      <TraceIcon>
        <StatusIcon />
      </TraceIcon>
      <TraceTitle>
        { part.output.skipped || part.output.uploaded.length === 0
          ? "資料のアップロード依頼（スキップ）"
          : `資料をアップロードしました：${part.output.uploaded.map( u => u.name ).join( "、" )}` }
      </TraceTitle>
    </TraceLine>
  )
}
