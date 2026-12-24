import { type AskUserToolPart } from "@/tools"
import { stripTrailingPeriods } from "@/lib/text/trailing-period"
import { StatusIcon } from "@/components/assistant/status-icon"
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"

export function AskUserPart({ part }: { part: AskUserToolPart }) {
  if (part.state !== "output-available") {
    return null
  }

  const count = part.output.length

  return (
    <TraceCollapsible>
      <TraceCollapsibleTrigger className="w-full justify-between text-teal hover:text-white">
        <TraceLine className="font-medium text-teal">
          <TraceIcon>
            <StatusIcon />
          </TraceIcon>
          <TraceTitle>{count}件の質問に回答しました</TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <dl className="flex flex-col gap-2 text-xs">
          {part.output.map((entry) => (
            <div key={entry.question}>
              <dt className="text-white/65">{stripTrailingPeriods(entry.question)}</dt>
              <dd className="text-white">{stripTrailingPeriods(entry.answer)}</dd>
            </div>
          ))}
        </dl>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}
