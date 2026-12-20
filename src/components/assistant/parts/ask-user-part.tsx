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
      <TraceCollapsibleTrigger>
        <TraceLine>
          <TraceIcon>
            <StatusIcon />
          </TraceIcon>
          <TraceTitle>
            {count}件の質問をしました
          </TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <dl className="flex flex-col gap-2">
          {part.output.map((entry) => (
            <div key={entry.question}>
              <dt>{stripTrailingPeriods(entry.question)}</dt>
              <dd className="text-foreground">{stripTrailingPeriods(entry.answer)}</dd>
            </div>
          ))}
        </dl>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}
