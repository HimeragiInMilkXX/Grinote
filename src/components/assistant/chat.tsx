"use client"

import { ChatMessage } from "@/components/assistant/chat-message"
import { PromptForm } from "@/components/assistant/prompt-form"
import { QuestionCard } from "@/components/assistant/question-card"
import { UploadRequestCard } from "@/components/assistant/upload-request-card"
import { Suggestions } from "@/components/assistant/suggestions"
import { ReplyFallback } from "@/components/assistant/reply-fallback"
import { Message, MessageContent } from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import { useChatContext } from "@/providers/chat-provider"
import { ProposalQuestionCard } from "./proposal-question-card"
import { useAtom, useSetAtom } from "jotai"
import { graphEditRequestAtom } from "@/atoms/graph_edit_request_atom"
import { graphEditReviewedProposalAtom } from "@/atoms/graph_edit_reviewed_proposal_atom"
import { X } from "lucide-react"
import { usePathname, useRouter } from "next/navigation"
import { useEffect } from "react"
import { useStore } from "jotai"
import { pendingAssistantPromptAtom } from "@/atoms/pending_assistant_prompt_atom"
import { assistantDrawerOpenAtom } from "./assistant-drawer"
import { RoadmapProposal } from "./roadmap-proposal"
import { AssistantMenu } from "./assistant-menu"
import { withoutOpsFor } from "@/lib/tree/tree-changes"
import { useAtomValue } from "jotai"
import { assistantPageContextAtom } from "@/atoms/assistant_page_context_atom"
import { readableErrorMessage } from "@/lib/ai/reply-status"

export function Chat({ project_id, project_name = "", variant = "drawer", appearance = "default", hideInlinePhaseProposal = false }: { project_id: string, project_name?: string, variant?: "drawer" | "page", appearance?: "default" | "counselling", hideInlinePhaseProposal?: boolean }) {

  const setGraphEditRequest = useSetAtom(graphEditRequestAtom);

  // what the user is looking at (open material / active task), sent with every request
  const context = useAtomValue(assistantPageContextAtom);

  const { messages, sendMessage, regenerate, status, stop, error, addToolOutput, setModel, resolvedModel, isBusy, lastMessage, pendingQuestion, pendingUpload, pendingProposal, models, replyIssue, isStalled, dismissStall } = useChatContext();

  const body = { model: resolvedModel, project_id, context }
  const pathname = usePathname()
  const router = useRouter()
  const store = useStore()
  const queued = useAtomValue(pendingAssistantPromptAtom)
  const setDrawerOpen = useSetAtom(assistantDrawerOpenAtom)

  useEffect(() => {
    if (!queued || isBusy || store.get(pendingAssistantPromptAtom) !== queued) return
    if (queued.projectId !== project_id || !pathname.startsWith(`/project/${project_id}/`)) {
      store.set(pendingAssistantPromptAtom, null)
      return
    }
    store.set(pendingAssistantPromptAtom, null)
    void sendMessage({ text: queued.text }, { body: { model: resolvedModel, project_id, context: queued.context } })
  }, [queued, isBusy, pathname, project_id, resolvedModel, sendMessage, store])

  const phaseProposal = lastMessage?.role === "assistant" && lastMessage.parts.findLast(part => part.type === "tool-propose_phases" && part.state === "output-available")

  // The last turn went wrong (or is stuck): show a card with a way forward.
  const fallbackKind = isBusy ? (isStalled ? "stalled" : null) : replyIssue
  const fallbackActions = {
    // Drops a trailing assistant message, or resends after a trailing user one.
    retry: () => regenerate({ body }),
    sendText: (text: string) => sendMessage({ text }, { body }),
    wait: dismissStall,
    stopAndRetry: async () => {
      // stop + regenerate can land in one render, so reset the detector here.
      dismissStall()
      await stop()
      await regenerate({ body })
    },
  }

  const [ reviewedIds, setReviewedIds ] = useAtom<string[]>( graphEditReviewedProposalAtom );

  const dismissProposal = (toolCallId: string) => {
    setReviewedIds((previous) =>
      previous.includes(toolCallId)
        ? previous
        : [...previous, toolCallId]
    );
  };

  const counselling = appearance === "counselling"

  return (
    <div className="mx-auto flex min-h-0 w-full flex-1 flex-col">
      {counselling ? (
        <div className="flex shrink-0 items-center justify-end gap-2 pb-2">
          <span aria-hidden className="h-px flex-1 bg-white/25" />
          <p className="text-sm font-semibold leading-tight text-white">Grinoteアシスタント</p>
          <AssistantMenu projectId={project_id} projectName={project_name} />
        </div>
      ) : (
        <div className={`flex shrink-0 items-center gap-2.5 p-4 ${variant === "drawer" ? "pl-14" : ""}`}>
          <p className="flex-1 text-right text-sm font-semibold leading-[21px] text-white">Grinoteアシスタント</p>
          <AssistantMenu projectId={project_id} projectName={project_name} />
          {variant === "drawer" && (
            <button
              type="button"
              aria-label="アシスタントを閉じる"
              onClick={() => setDrawerOpen(false)}
              className="flex h-[22px] w-[28px] cursor-pointer items-center justify-center rounded-lg text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X className="size-5" />
            </button>
          )}
        </div>
      )}
      {/* Default display when the chat is empty */}
      {messages.length === 0 ? (
        counselling ? (
          <div className="flex flex-1 items-center justify-end py-6 pr-1 text-right">
            <p className="text-sm text-white/60">AIと相談しながらロードマップを作れます</p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-[22px] py-6">
            <div className="mx-auto flex w-full max-w-[672px] flex-col items-center gap-4 text-center">
              <h2 className="text-[22px] font-bold leading-[33px] text-white">何をお手伝いしましょうか？</h2>
              <p className="max-w-[620px] text-sm font-normal leading-[21px] text-white">
                モデルを選んで、気軽に相談してください。目標の分解、スケジュール、資料探しまでサポートします
              </p>
              <Suggestions
                projectId={project_id}
                onSelect={(prompt) =>
                  sendMessage(
                    { text: prompt },
                    { body: { model: resolvedModel, project_id, context } }
                  )
                }
              />
            </div>
          </div>
        )
      ) : (
        <MessageScrollerProvider>
          <MessageScroller className="flex-1">
            <MessageScrollerViewport>
              <MessageScrollerContent className="mx-auto flex w-full max-w-[672px] flex-col gap-4 px-[22px] py-5">
                {messages.map((message) => (
                  <MessageScrollerItem
                    key={message.id}
                    messageId={message.id}
                    scrollAnchor={message.role === "user"}
                  >
                    <ChatMessage
                      message={message}
                      isStreaming={isBusy && message.id === lastMessage?.id}
                      onRetry={
                        !isBusy && message.id === lastMessage?.id
                          ? () =>
                              regenerate({
                                messageId: message.id,
                                body: { model: resolvedModel, project_id, context },
                              })
                          : undefined
                      }
                    />
                  </MessageScrollerItem>
                ))}
                {status === "submitted" && (
                  <MessageScrollerItem messageId="thinking">
                    <Message>
                      <MessageContent>
                        <p className="shimmer text-sm leading-[21px] text-white/90">考えています…</p>
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                )}
                {fallbackKind && (
                  <MessageScrollerItem messageId="reply-fallback">
                    <ReplyFallback
                      kind={fallbackKind}
                      errorMessage={readableErrorMessage(error)}
                      autoRetried={
                        lastMessage?.role === "assistant" &&
                        lastMessage.metadata?.autoRetried
                      }
                      actions={fallbackActions}
                    />
                  </MessageScrollerItem>
                )}
              </MessageScrollerContent>
              {pendingQuestion && (
                <QuestionCard
                  part={pendingQuestion}
                  onAnswer={(toolCallId, answer) =>
                    addToolOutput({
                      tool: "ask_user",
                      toolCallId,
                      output: answer,
                      options: { body: { model: resolvedModel, project_id, context } },
                    })
                  }
                />
              )}

              {pendingUpload && (
                <UploadRequestCard
                  key={pendingUpload.toolCallId}
                  part={pendingUpload}
                  project_id={project_id}
                  onAnswer={(toolCallId, output) =>
                    addToolOutput({
                      tool: "request_material_upload",
                      toolCallId,
                      output,
                      options: { body: { model: resolvedModel, project_id, context } },
                    })
                  }
                />
              )}

              {(!hideInlinePhaseProposal && !isBusy && phaseProposal && phaseProposal.type === "tool-propose_phases" && phaseProposal.state === "output-available" && phaseProposal.output.projectId === project_id && !reviewedIds.includes(phaseProposal.toolCallId)) && (
                <RoadmapProposal key={phaseProposal.toolCallId} draft={phaseProposal.output}
                  onFinish={accepted => {
                    dismissProposal(phaseProposal.toolCallId)
                    if (accepted && variant === "drawer") setDrawerOpen(false)
                  }}
                  onRevise={text => {
                    dismissProposal(phaseProposal.toolCallId)
                    const draft = phaseProposal.output
                    const count = draft.phases.length
                    void sendMessage({ text: `ロードマップ案を修正してください。propose_phases の ${draft.mode} を使います。${count ? `フェーズ数は${count}件です。` : ""}修正内容：${text}` }, { body: { ...body, context: { ...context, phase_count: count || undefined } } })
                  }}/>
              )}

              {/* Review on Proposal */}
              {(!isBusy && pendingProposal && !reviewedIds.includes(pendingProposal.toolCallId)) && (
                <ProposalQuestionCard
                  part={pendingProposal}
                  key={pendingProposal.toolCallId}
                  onAccept={(allowedProtectedIds) => {
                    const output = pendingProposal.output
                    if (!output?.ops) return
                    const deniedIds = output.protectedNodes
                      .map((node) => node.id)
                      .filter((id) => !allowedProtectedIds.includes(id))
                    setGraphEditRequest({
                      project_id,
                      phaseId: output.phaseId,
                      goal: output.goal,
                      ops: withoutOpsFor(output.ops, deniedIds),
                      allowedProtectedIds,
                      warnings: output.warnings,
                    })
                    dismissProposal(pendingProposal.toolCallId)
                    setDrawerOpen(false)
                    router.push(`/project/${project_id}/tree?phase=${output.phaseId}&isInitialEditMode=true`)
                  }}
                  onReject={() => dismissProposal(pendingProposal.toolCallId)}
                  onRequestChanges={request => {
                    sendMessage({ text: `ツリーの変更案を修正してください。修正内容：${request}` }, { body: { model: resolvedModel, project_id, context } })
                    dismissProposal(pendingProposal.toolCallId)
                  }}
                />
              )}
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>
      )}

      <div className={counselling ? "w-full shrink-0 pt-2" : "mx-auto flex w-full max-w-[672px] shrink-0 flex-col items-center p-[18px]"}>
        <div className={counselling ? "w-full" : "w-full max-w-[636px]"}>
          <PromptForm
            models={models}
            model={resolvedModel}
            onModelChange={setModel}
            isBusy={isBusy}
            appearance={appearance}
            onSubmit={(text) =>
              sendMessage({ text }, { body: { model: resolvedModel, project_id, context } })
            }
            onStop={() => stop()}
          />
        </div>
      </div>
    </div>
  )
}
