import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  validateUIMessages,
  type FinishReason,
  type InferUIMessageChunk,
  type ModelMessage,
  type TextStreamPart,
  type ToolSet,
} from "ai"

import { isModelAllowed } from "@/lib/ai/models"
import {
  getDefaultModelId,
  getModelWithFallback,
  isGoogleModel,
} from "@/lib/ai/provider"
import { describeChatError } from "@/lib/ai/errors"
import {
  getTools,
  type ChatUIMessage,
} from "@/tools"
import { generateSystemPrompt, parsePageContext } from "@/lib/ai/system-prompt"
import { createClient } from "@/utils/supabase/server"
import { loadProjectPhase } from "@/lib/phases/data"

export const maxDuration = 60

const MAX_OUTPUT_TOKENS = 8192
// material research chains list_materials, get_graph_info, web_search and propose_materials
const MAX_STEPS = 8

// Sent (hidden from the UI) when the model thought but returned nothing.
const EMPTY_REPLY_NUDGE =
  "考えた内容をもとに、ユーザーへの回答を文章で簡潔に伝えてください。"

export async function POST(req: Request) {
  let body: { model?: unknown, project_id: string, context?: unknown }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: "リクエストの形式が正しくありません。" }, { status: 400 })
  }

  const model = (body as { model?: unknown })?.model
  const modelId = typeof model === "string" ? model : getDefaultModelId()

  const projectId = body.project_id;

  if (typeof projectId !== "string" || !projectId) {
    return Response.json({ error: "project_id が必要です。" }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: "ログインしてください。" }, { status: 401 })
  const { data: project } = await supabase.from("projects").select("id, status").eq("id", projectId).eq("user_id", user.id).maybeSingle()
  if (!project) return Response.json({ error: "プロジェクトが見つかりません。" }, { status: 404 })

  const pageContext = parsePageContext(body.context)
  const viewedPhase = pageContext.viewed_phase_id ? await loadProjectPhase(supabase, projectId, pageContext.viewed_phase_id) : null
  if (pageContext.viewed_phase_id && !viewedPhase) {
    return Response.json({ error: "フェーズが見つかりません。" }, { status: 404 })
  }

  if (!isModelAllowed(modelId)) {
    return Response.json(
      { error: `モデル「${modelId}」は利用できません。` },
      { status: 400 }
    )
  }

  const tools = getTools(modelId, projectId, project.status !== "active" || Boolean(viewedPhase && viewedPhase.status !== "active"), pageContext.phase_count)

  // Validate the shape of every message and tool part before trusting it.
  let messages: ChatUIMessage[]
  try {
    messages = await validateUIMessages<ChatUIMessage>({
      messages: (body as { messages?: unknown })?.messages,
      tools: tools as Parameters<typeof validateUIMessages>[0]["tools"],
    })
  } catch {
    return Response.json({ error: "メッセージの形式が正しくありません。" }, { status: 400 })
  }

  const modelMessages = await convertToModelMessages(messages)
  const system = generateSystemPrompt(projectId, pageContext)

  // Gemini falls back to the local models when it fails before answering;
  // the model that actually answered goes into the finish metadata.
  let answeredBy = modelId
  const chatModel = getModelWithFallback(modelId, {
    onModel: (id) => {
      answeredBy = id
    },
  })

  const run = (input: ModelMessage[], steps: number) =>
    streamText({
      model: chatModel,
      messages: input,
      tools,
      stopWhen: isStepCount(steps),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      // The fallback chain already moves on from a failing model. SDK retries
      // would rerun the whole chain (a silent Gemini waits 20 s each time),
      // pushing the reply past maxDuration and repeating billed calls.
      maxRetries: 0,
      abortSignal: req.signal,
      system,
      // Ignored by the local models.
      providerOptions: isGoogleModel(modelId)
        ? { google: { thinkingConfig: { includeThoughts: true } } }
        : undefined,
    })

  // Log the real cause, send the user a short readable message.
  const onError = (error: unknown) => {
    console.error("[chat]", error)
    return describeChatError(error, answeredBy)
  }

  // A reply after ask_user continues the last message, so count its parts.
  const lastMessage = messages.at(-1)
  let reasoningCount =
    lastMessage?.role === "assistant"
      ? lastMessage.parts.filter((part) => part.type === "reasoning").length
      : 0
  const reasoningStarts = new Map<string, { index: number; time: number }>()

  // The AI SDK does not time reasoning, so time each block here.
  const messageMetadata = ({ part }: { part: TextStreamPart<ToolSet> }) => {
    if (part.type === "reasoning-start") {
      reasoningStarts.set(part.id, {
        index: reasoningCount++,
        time: Date.now(),
      })
    }

    const start =
      part.type === "reasoning-end"
        ? reasoningStarts.get(part.id)
        : undefined

    if (!start) {
      return undefined
    }

    return {
      reasoningDurations: { [start.index]: Date.now() - start.time },
    }
  }

  const stream = createUIMessageStream<ChatUIMessage>({
    // A reply after ask_user (or an upload request) continues the last
    // assistant message: without this the SDK stamps a new id on the start
    // chunk and the client appends a second copy of every earlier step.
    originalMessages: messages,
    onError,
    execute: async ({ writer }) => {
      // writer.merge drains in the background; copy each run in order so the
      // retry and the final finish chunk never overtake earlier chunks.
      const pipe = async (ui: ReadableStream<InferUIMessageChunk<ChatUIMessage>>) => {
        const reader = ui.getReader()
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          writer.write(value)
        }
      }

      const first = run(modelMessages, MAX_STEPS)
      await pipe(
        toUIMessageStream<ToolSet, ChatUIMessage>({
          stream: first.stream,
          sendSources: true,
          sendFinish: false,
          messageMetadata,
          onError,
        })
      )

      let steps: Awaited<typeof first.steps>
      let finishReason: FinishReason
      try {
        steps = await first.steps
        finishReason = await first.finishReason
      } catch {
        // The error chunk was already sent (or the user stopped); with no
        // finish chunk the client shows its fallback card.
        return
      }

      // Only reasoning came back (often the token budget went to thinking):
      // nudge the model once more inside the same reply.
      const isEmptyTurn =
        steps.every(
          (step) => step.text.trim() === "" && step.toolCalls.length === 0
        ) &&
        (finishReason === "stop" ||
          finishReason === "length" ||
          finishReason === "other")

      let autoRetried = false
      if (isEmptyTurn && !req.signal.aborted) {
        autoRetried = true
        const second = run(
          [...modelMessages, { role: "user", content: EMPTY_REPLY_NUDGE }],
          Math.max(1, MAX_STEPS - steps.length)
        )
        await pipe(
          toUIMessageStream<ToolSet, ChatUIMessage>({
            stream: second.stream,
            sendSources: true,
            sendStart: false,
            sendFinish: false,
            messageMetadata,
            onError,
          })
        )
        try {
          finishReason = await second.finishReason
        } catch {
          return
        }
      }

      if (req.signal.aborted) return

      writer.write({
        type: "finish",
        finishReason,
        messageMetadata: {
          finishReason,
          autoRetried,
          ...(answeredBy !== modelId ? { answeredBy } : {}),
        },
      })
    },
  })

  return createUIMessageStreamResponse({ stream })
}
