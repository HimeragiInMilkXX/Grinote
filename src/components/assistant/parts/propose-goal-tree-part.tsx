"use client"

import { type ProposeGoalTreeToolPart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { ChangeList, DiffCountBadges } from "@/components/flow/generated/change-format"
import { ErrorTrace, PendingTrace } from "./schedule-parts"

export function ProposeGoalTreePart({
  part,
  isStreaming,
}: {
  part: ProposeGoalTreeToolPart
  isStreaming: boolean
}) {

  if (part.state === "output-available") {
    const diff = part.output?.diff
    return (
      <TraceCollapsible>
        <TraceCollapsibleTrigger className="w-full justify-between text-teal hover:text-white">
          <TraceLine className="font-medium text-teal">
            <TraceIcon>
              <StatusIcon />
            </TraceIcon>
            <TraceTitle>
              <span className="inline-flex flex-wrap items-center gap-2">
                ツリー変更案 {diff && <DiffCountBadges diff={diff} />}
              </span>
            </TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>

        <TraceCollapsibleContent>
          <div className="flex flex-col gap-3 bg-selected p-3 text-white">
            {part.output?.goal && <p className="text-xs font-medium text-white">{part.output.goal}</p>}
            {diff ? <ChangeList diff={diff} /> : null}
            <details>
              <summary className="cursor-pointer text-[11px] text-white/65">詳細（JSON）</summary>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap wrap-break-word text-[10px] text-white/80">
                {JSON.stringify(part.output, null, 2)}
              </pre>
            </details>
          </div>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    )
  }

  if (part.state === "output-error") {
    return <ErrorTrace title="ツリー変更案の作成に失敗しました" errorText={part.errorText} />
  }

  return (
    <PendingTrace
      isStreaming={isStreaming}
      running="ツリー変更案を作成中…"
      aborted="ツリー変更案の作成が中断されました"
    />
  )
}
