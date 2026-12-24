"use client"

import { type ListMaterialsToolPart, type ReadMaterialToolPart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import { TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { ErrorTrace, PendingTrace } from "./schedule-parts"

/** Read-only material tools (list_materials / read_material). */
export function MaterialReadPart({
  part,
  isStreaming,
}: {
  part: ListMaterialsToolPart | ReadMaterialToolPart
  isStreaming: boolean
}) {

  const target = part.type === "tool-read_material"
    ? `マテリアル #${part.input?.material_id ?? "?"}`
    : "マテリアル一覧"

  if (part.state === "output-available") {
    const detail = part.type === "tool-list_materials"
      ? `（${part.output.materials.length}件）`
      : part.output?.name ? `「${part.output.name}」` : ""
    return (
      <TraceLine className="font-medium text-teal">
        <TraceIcon>
          <StatusIcon />
        </TraceIcon>
        <TraceTitle>{target}を読み込みました{detail}</TraceTitle>
      </TraceLine>
    )
  }

  if (part.state === "output-error") {
    return <ErrorTrace title={`${target}の読み込みに失敗しました`} errorText={part.errorText} />
  }

  return (
    <PendingTrace
      isStreaming={isStreaming}
      running={`${target}を読み込み中…`}
      aborted={`${target}を読み込めませんでした`}
    />
  )
}
