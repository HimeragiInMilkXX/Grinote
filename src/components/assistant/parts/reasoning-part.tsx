"use client"

import * as React from "react"

import { type ReasoningMessagePart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"

export function ReasoningPart({
  part,
  isStreaming,
  duration,
}: {
  part: ReasoningMessagePart
  isStreaming: boolean
  duration?: number
}) {
  const [open, setOpen] = React.useState<boolean>()
  const running = isStreaming && part.state === "streaming"
  // The stream ended while this block was still being written.
  const cutOff = !isStreaming && part.state === "streaming"
  const status = running ? "running" : cutOff ? "error" : undefined

  const line = (
    <TraceLine
      status={status}
      className={status ? undefined : "font-medium text-[#d8a7c2]"}
    >
      <TraceIcon>
        <StatusIcon status={status} />
      </TraceIcon>
      <TraceTitle>
        {running ? "考え中…" : cutOff ? "思考が中断されました" : "思考プロセスを表示"}
      </TraceTitle>
      {!running && !cutOff && duration !== undefined && (
        <TraceDescription className="text-[#d8a7c2]/80">
          （{Math.max(1, Math.round(duration / 1000))}秒）
        </TraceDescription>
      )}
    </TraceLine>
  )

  if (!part.text) {
    return line
  }

  // Open while the model thinks, then close, unless the person toggled it.
  return (
    <TraceCollapsible open={open ?? running} onOpenChange={setOpen}>
      <TraceCollapsibleTrigger className="w-full justify-between text-[#d8a7c2] hover:text-white">
        {line}
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="whitespace-pre-wrap text-xs text-white/80">
        {part.text}
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}
