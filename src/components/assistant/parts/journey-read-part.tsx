"use client"

import { type ListJourneyToolPart, type ReadJourneyEntryToolPart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import { TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { ErrorTrace, PendingTrace } from "./schedule-parts"

/** Read-only journey tools (list_journey / read_journey_entry). */
export function JourneyReadPart({
  part,
  isStreaming,
}: {
  part: ListJourneyToolPart | ReadJourneyEntryToolPart
  isStreaming: boolean
}) {

  const target = part.type === "tool-read_journey_entry"
    ? "ジャーニーの記録"
    : "ジャーニー"

  if (part.state === "output-available") {
    const detail = part.type === "tool-list_journey"
      ? `（${part.output.entries.length}件）`
      : part.output?.task_name ? `「${part.output.task_name}」` : ""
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
