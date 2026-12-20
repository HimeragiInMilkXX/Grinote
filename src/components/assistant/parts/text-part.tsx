"use client"

import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

import { remarkStripTrailingPeriods } from "@/lib/text/trailing-period"

import { MarkdownPre } from "@/components/assistant/markdown-code"
import { type TextMessagePart } from "@/tools"

export function TextPart({ part }: { part: TextMessagePart }) {
  return (
    <div className="typeset typeset-docs">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkStripTrailingPeriods]}
        components={{ pre: MarkdownPre }}
      >
        {part.text}
      </ReactMarkdown>
    </div>
  )
}
