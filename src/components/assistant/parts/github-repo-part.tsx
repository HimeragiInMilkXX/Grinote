import { type GithubRepoToolPart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block"
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"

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
      <TraceLine status={isStreaming ? "running" : "error"}>
        <TraceIcon>
          <StatusIcon status={isStreaming ? "running" : "error"} />
        </TraceIcon>
        <TraceTitle>
          {repo}を{isStreaming ? "調べています..." : "調べられませんでした"}
        </TraceTitle>
      </TraceLine>
    )
  }

  // The tool returns { error } instead of throwing, so both read the same.
  const output =
    part.state === "output-available" ? part.output : { error: part.errorText }

  if ("error" in output) {
    return (
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine status="error">
            <TraceIcon>
              <StatusIcon status="error" />
            </TraceIcon>
            <TraceTitle>{repo}を調べられませんでした</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <CodeBlock size="sm" variant="destructive">
            <CodeBlockContent wrap className="max-h-64">
              {output.error}
            </CodeBlockContent>
          </CodeBlock>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    )
  }

  return (
    <TraceCollapsible>
      <TraceCollapsibleTrigger>
        <TraceLine>
          <TraceIcon>
            <StatusIcon />
          </TraceIcon>
          <TraceTitle>{repo}を調べました</TraceTitle>
          <TraceDescription>スター {formatCount(output.stars)}</TraceDescription>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <CodeBlock size="sm">
          <CodeBlockContent wrap className="max-h-64">
            {JSON.stringify(output, null, 2)}
          </CodeBlockContent>
        </CodeBlock>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}
