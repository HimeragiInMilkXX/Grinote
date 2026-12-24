import { type WebSearchToolPart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import { TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { ErrorTrace, PendingTrace } from "./schedule-parts"

export function WebSearchPart({
  part,
  isStreaming,
}: {
  part: WebSearchToolPart
  isStreaming: boolean
}) {
  const query = part.input?.query
  const target = query ? `「${query}」のウェブ検索` : "ウェブ検索"

  if (part.state === "output-available") {
    return (
      <TraceLine className="font-medium text-teal">
        <TraceIcon>
          <StatusIcon />
        </TraceIcon>
        <TraceTitle>{target}を実行しました</TraceTitle>
      </TraceLine>
    )
  }

  if (part.state === "output-error") {
    return <ErrorTrace title={`${target}に失敗しました`} errorText={part.errorText} />
  }

  return (
    <PendingTrace
      isStreaming={isStreaming}
      running={`${target}を実行中…`}
      aborted={`${target}を実行できませんでした`}
    />
  )
}
