"use client"

import { ChatMessage } from "@/components/assistant/chat-message"
import { PromptForm } from "@/components/assistant/prompt-form"
import { QuestionCard } from "@/components/assistant/question-card"
import { UploadRequestCard } from "@/components/assistant/upload-request-card"
import { StatusIcon } from "@/components/assistant/status-icon"
import { Suggestions } from "@/components/assistant/suggestions"
import { ReplyFallback } from "@/components/assistant/reply-fallback"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Message, MessageContent } from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import { Trace, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { useChatContext } from "@/providers/chat-provider"
import { ProposalQuestionCard } from "./proposal-question-card"
import { useAtom, useSetAtom } from "jotai"
import { graphEditRequestAtom } from "@/atoms/graph_edit_request_atom"
import { graphEditReviewedProposalAtom } from "@/atoms/graph_edit_reviewed_proposal_atom"
import { redirect } from "next/navigation"
import { withoutOpsFor } from "@/lib/tree/tree-changes"
import { useAtomValue } from "jotai"
import { assistantPageContextAtom } from "@/atoms/assistant_page_context_atom"
import { readableErrorMessage } from "@/lib/ai/reply-status"

export function Chat({ project_id }: { project_id: string }) {

  const setGraphEditRequest = useSetAtom(graphEditRequestAtom);

  // what the user is looking at (open material / active task), sent with every request
  const context = useAtomValue(assistantPageContextAtom);

  const { messages, sendMessage, regenerate, status, stop, error, addToolOutput, setModel, resolvedModel, isBusy, lastMessage, pendingQuestion, pendingUpload, pendingProposal, models, replyIssue, isStalled, dismissStall } = useChatContext();

  const body = { model: resolvedModel, project_id, context }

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

  return (
    <div className="mx-auto flex min-h-0 w-full flex-1 flex-col">
      <p className="p-6 self-end text-xs leading-tight text-gray-300 font-medium"> Grinoteアシスタント </p>
      {/* Default display when the chat is empty */}
      {messages.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <Empty>
            <EmptyHeader>
              <EmptyTitle>何をお手伝いしましょうか？</EmptyTitle>
              <EmptyDescription>
                モデルを選んで、気軽に相談してください。目標の分解、スケジュール、資料探しまでサポートします。
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Suggestions
                onSelect={(prompt) =>
                  sendMessage(
                    { text: prompt },
                    { body: { model: resolvedModel, project_id, context } }
                  )
                }
              />
            </EmptyContent>
          </Empty>
        </div>
      ) : (
        <MessageScrollerProvider>
          <MessageScroller className="flex-1">
            <MessageScrollerViewport>
              <MessageScrollerContent className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-6">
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
                        <Trace>
                          <TraceLine status="running">
                            <TraceIcon>
                              <StatusIcon status="running" />
                            </TraceIcon>
                            <TraceTitle>Thinking</TraceTitle>
                          </TraceLine>
                        </Trace>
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
                      goal: output.goal,
                      ops: withoutOpsFor(output.ops, deniedIds),
                      allowedProtectedIds,
                      warnings: output.warnings,
                    })
                    dismissProposal(pendingProposal.toolCallId)
                    redirect(`/project/${project_id}/tree?isInitialEditMode=true`)
                  }}
                  onReject={() => dismissProposal(pendingProposal.toolCallId)}
                  onRequestChanges={request => {
                    sendMessage({ text: `Please revise the proposed tree changes. My requested changes: ${request}` }, { body: { model: resolvedModel, project_id, context } })
                    dismissProposal(pendingProposal.toolCallId)
                  }}
                />
              )}
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>
      )}

      <div className="mx-auto flex w-full max-w-2xl flex-col gap-2 px-6 pb-6">
        <PromptForm
          models={models}
          model={resolvedModel}
          onModelChange={setModel}
          isBusy={isBusy}
          onSubmit={(text) =>
            sendMessage({ text }, { body: { model: resolvedModel, project_id, context } })
          }
          onStop={() => stop()}
        />
      </div>
    </div>
  )
}
