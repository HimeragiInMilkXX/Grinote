import { type GetGraphInfoToolPart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import { TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { ErrorTrace, PendingTrace } from "./schedule-parts"

export function GetGraphInfoPart({
  part,
  isStreaming,
}: {
  part: GetGraphInfoToolPart
  isStreaming: boolean
}) {
  const target = part.input?.project_id
    ? `ID「${part.input.project_id}」のグラフ情報`
    : "グラフ情報"

  if (part.state === "output-available") {
    return (
      <TraceLine className="font-medium text-teal">
        <TraceIcon>
          <StatusIcon />
        </TraceIcon>
        <TraceTitle>グラフ情報を読み込みました</TraceTitle>
      </TraceLine>
    )
  }

  if (part.state === "output-error") {
    return <ErrorTrace title={`${target}の取得に失敗しました`} errorText={part.errorText} />
  }

  return (
    <PendingTrace
      isStreaming={isStreaming}
      running={`${target}を取得中…`}
      aborted={`${target}を取得できませんでした`}
    />
  )
}
