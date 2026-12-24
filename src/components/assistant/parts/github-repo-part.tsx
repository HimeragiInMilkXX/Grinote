import { type GithubRepoToolPart } from "@/tools"
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block"
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
} from "@/components/ui/trace"
import { ErrorTrace, PendingTrace } from "./schedule-parts"
import { EXTENDED_RESULT_CARD } from "@/components/assistant/card-styles"

const formatCount = new Intl.NumberFormat("ja", {
  notation: "compact",
  maximumFractionDigits: 1,
}).format

export function GithubRepoPart({
  part,
  isStreaming,
}: {
  part: GithubRepoToolPart
  isStreaming: boolean
}) {
  const repo = part.input?.repo ?? "リポジトリ"

  if (part.state !== "output-available" && part.state !== "output-error") {
    return (
      <PendingTrace
        isStreaming={isStreaming}
        running={`${repo}を調べています…`}
        aborted={`${repo}を調べられませんでした`}
      />
    )
  }

  // The tool returns { error } instead of throwing, so both read the same.
  const output =
    part.state === "output-available" ? part.output : { error: part.errorText }

  if ("error" in output) {
    return <ErrorTrace title={`${repo}を調べられませんでした`} errorText={output.error} />
  }

  return (
    <TraceCollapsible className={EXTENDED_RESULT_CARD}>
      <TraceCollapsibleTrigger className="w-full flex-col items-start gap-1 text-left">
        <span className="text-[10px] font-semibold text-teal">GitHub リポジトリ参照</span>
        <span className="text-[13px] font-semibold text-white">{repo}</span>
        <span className="text-[11px] text-white/65">
          {output.description ? `${output.description} ・ ` : ""}スター {formatCount(output.stars)}
        </span>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="ml-0 border-l-0 pr-0 pl-0">
        <CodeBlock size="sm">
          <CodeBlockContent wrap className="max-h-64">
            {JSON.stringify(output, null, 2)}
          </CodeBlockContent>
        </CodeBlock>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}
