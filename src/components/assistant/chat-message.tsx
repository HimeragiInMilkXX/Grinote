"use client"

import {
  type ChatMessagePart,
  type ChatUIMessage,
  type TextMessagePart,
} from "@/tools"
import { getModelInfo } from "@/lib/ai/models"
import { stripTrailingPeriods } from "@/lib/text/trailing-period"
import { MessageActions } from "@/components/assistant/message-actions"
import { AskUserPart } from "@/components/assistant/parts/ask-user-part"
import { GithubRepoPart } from "@/components/assistant/parts/github-repo-part"
import { ReasoningPart } from "@/components/assistant/parts/reasoning-part"
import { SourcesPart } from "@/components/assistant/parts/sources-part"
import { TextPart } from "@/components/assistant/parts/text-part"
import { WebSearchPart } from "@/components/assistant/parts/web-search-part"
import { Message, MessageContent } from "@/components/ui/message"
import { Trace } from "@/components/ui/trace"
import { TRACE_CARD_WARNING } from "./card-styles"
import { ProposeGoalTreePart } from "./parts/propose-goal-tree-part"
import { GetProjectInfoPart } from "./parts/get-project-info-part"
import { GetGraphInfoPart } from "./parts/get-graph-info-part"
import { MaterialReadPart } from "./parts/material-read-part"
import { JourneyReadPart } from "./parts/journey-read-part"
import { ProposeMaterialsPart } from "./parts/propose-materials-part"
import { DraftMemoPart } from "./parts/draft-memo-part"
import { ProposeSchedulePart, ScheduleReadPart } from "./parts/schedule-parts"
import { InspectMaterialFilePart, RequestMaterialUploadPart } from "./parts/material-file-parts"
import { ProposeProjectSettingsPart } from "./parts/project-settings-proposal-part"

type StepPart = Extract<
  ChatMessagePart,
  {
    type: "reasoning" | "tool-github_repo" | "tool-ask_user" | "tool-web_search" | "tool-propose_goal_tree" | "tool-get_project_info" | "tool-get_graph_info" | "tool-list_materials" | "tool-read_material" | "tool-propose_materials" | "tool-draft_memo" | "tool-list_journey" | "tool-read_journey_entry" | "tool-list_schedule" | "tool-propose_schedule" | "tool-inspect_material_file" | "tool-request_material_upload" | "tool-propose_project_settings"
  }
>

export function ChatMessage({
  message,
  isStreaming = false,
  onRetry,
}: {
  message: ChatUIMessage
  isStreaming?: boolean
  onRetry?: () => void
}) {
  if (message.role === "user") {
    return (
      <Message align="start" className="w-full">
        <MessageContent className="w-full">
          <div className="w-full bg-selected p-2.5 text-sm leading-[21px] text-white wrap-break-word whitespace-pre-wrap">
            {stripTrailingPeriods(
              message.parts
                .filter((part) => part.type === "text")
                .map((part) => part.text)
                .join("")
            )}
          </div>
        </MessageContent>
      </Message>
    )
  }

  const blocks = groupParts(message.parts)
  const reasoningParts = message.parts.filter(
    (part) => part.type === "reasoning"
  )
  const text = blocks
    .flatMap((block) => (Array.isArray(block) ? [] : block.text))
    .join("\n\n")

  return (
    <Message align="start">
      <MessageContent>
        {blocks.map((block, index) =>
          Array.isArray(block) ? (
            <Trace key={index}>
              {block.map((part, partIndex) => {
                switch (part.type) {
                  case "reasoning":
                    return (
                      <ReasoningPart
                        key={partIndex}
                        part={part}
                        isStreaming={isStreaming}
                        duration={
                          message.metadata?.reasoningDurations?.[
                            reasoningParts.indexOf(part)
                          ]
                        }
                      />
                    )
                  case "tool-github_repo":
                    return (
                      <GithubRepoPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-ask_user":
                    return <AskUserPart key={part.toolCallId} part={part} />
                  case "tool-web_search":
                    return (
                      <WebSearchPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-get_project_info":
                    return (
                      <GetProjectInfoPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-get_graph_info":
                    return (
                      <GetGraphInfoPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-propose_goal_tree":
                    return (
                      <ProposeGoalTreePart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-list_materials":
                  case "tool-read_material":
                    return (
                      <MaterialReadPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-list_journey":
                  case "tool-read_journey_entry":
                    return (
                      <JourneyReadPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-propose_materials":
                    return (
                      <ProposeMaterialsPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-draft_memo":
                    return (
                      <DraftMemoPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-list_schedule":
                    return (
                      <ScheduleReadPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-propose_schedule":
                    return (
                      <ProposeSchedulePart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-inspect_material_file":
                    return (
                      <InspectMaterialFilePart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-request_material_upload":
                    return (
                      <RequestMaterialUploadPart
                        key={part.toolCallId}
                        part={part}
                      />
                    )
                  case "tool-propose_project_settings":
                    return (
                      <ProposeProjectSettingsPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                }
              })}
            </Trace>
          ) : (
            <TextPart key={index} part={block} />
          )
        )}
        {!isStreaming && message.metadata?.answeredBy && (
          <div className={TRACE_CARD_WARNING}>
            <p className="text-xs font-bold text-warning">予備モデルで回答しました</p>
            <p className="text-[11px] leading-[1.45] text-white/80">
              選択したモデルが使えなかったため、
              {getModelInfo(message.metadata.answeredBy)?.name ??
                message.metadata.answeredBy}
              （予備）で回答しました
            </p>
          </div>
        )}
        {!isStreaming && <SourcesPart parts={message.parts} />}
        {!isStreaming && text && (
          <MessageActions text={text} onRetry={onRetry} />
        )}
      </MessageContent>
    </Message>
  )
}

// Text splits the steps into runs, and each run of steps gets its own Trace.
function groupParts(parts: ChatMessagePart[]) {
  return mergeTextParts(parts).reduce<(TextMessagePart | StepPart[])[]>(
    (blocks, part) => {
      if (part.type === "text") {
        if (part.text.trim()) {
          blocks.push(part)
        }
        return blocks
      }

      if (!isStepPart(part)) {
        return blocks
      }

      const last = blocks.at(-1)
      if (Array.isArray(last)) {
        last.push(part)
      } else {
        blocks.push([part])
      }
      return blocks
    },
    []
  )
}

function isStepPart(part: ChatMessagePart): part is StepPart {
  // An unanswered question shows in the QuestionCard, not in the Trace.
  if (part.type === "tool-ask_user" || part.type === "tool-request_material_upload") {
    return part.state === "output-available"
  }

  return (
    part.type === "reasoning" ||
    part.type === "tool-github_repo" ||
    part.type === "tool-web_search" ||
    part.type === "tool-propose_goal_tree" ||
    part.type === "tool-get_project_info" ||
    part.type === "tool-get_graph_info" ||
    part.type === "tool-list_materials" ||
    part.type === "tool-read_material" ||
    part.type === "tool-propose_materials" ||
    part.type === "tool-draft_memo" ||
    part.type === "tool-list_journey" ||
    part.type === "tool-read_journey_entry" ||
    part.type === "tool-list_schedule" ||
    part.type === "tool-propose_schedule" ||
    part.type === "tool-inspect_material_file" ||
    part.type === "tool-propose_project_settings"
  )
}

// Web search replies stream one text part per citation, so join them back
// into one markdown document.
function mergeTextParts(parts: ChatMessagePart[]) {
  return parts
    .filter((part) => part.type !== "source-url")
    .reduce<ChatMessagePart[]>((merged, part) => {
      const last = merged.at(-1)
      if (part.type === "text" && last?.type === "text") {
        merged[merged.length - 1] = { ...part, text: last.text + part.text }
        return merged
      }
      merged.push(part)
      return merged
    }, [])
}
