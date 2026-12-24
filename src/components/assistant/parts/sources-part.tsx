import { type ChatMessagePart, type SourceUrlPart } from "@/tools"
import { safeHttpUrl } from "@/lib/ai/assistant-utils"
import { EXTENDED_RESULT_CARD } from "@/components/assistant/card-styles"

export function SourcesPart({ parts }: { parts: ChatMessagePart[] }) {
  const sources = getUniqueSources(parts)

  if (sources.length === 0) {
    return null
  }

  return (
    <div className={EXTENDED_RESULT_CARD}>
      <p className="text-[10px] font-semibold text-teal">
        Web 検索ソース（{sources.length}件）
      </p>
      <ul className="flex flex-col gap-1.5">
        {sources.map((source) => (
          <li key={source.url}>
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="block truncate text-xs font-medium text-white/90 transition-colors hover:text-teal"
            >
              ↗ {source.title || getHostname(source.url)}
              <span className="sr-only">（新しいタブで開く）</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function getUniqueSources(parts: ChatMessagePart[]) {
  return parts
    .filter((part): part is SourceUrlPart => part.type === "source-url")
    .filter((source) => safeHttpUrl(source.url))
    .filter(
      (source, index, all) =>
        all.findIndex((other) => other.url === source.url) === index
    )
}

function getHostname(url: string) {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}
