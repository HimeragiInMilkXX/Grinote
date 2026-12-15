import type {
  LanguageModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider"

export interface FallbackEntry {
  model: LanguageModelV4
  /** Per-model overrides (e.g. `temperature: 0` only for local models). */
  callOptions?: Partial<LanguageModelV4CallOptions>
  /**
   * Streamed calls only: abort and move on when no real part arrives within
   * this many ms. Leave it out for no limit (local models can take a while to
   * load and cost nothing).
   */
  firstOutputTimeoutMs?: number
}

export interface FallbackHooks {
  /** A model failed before answering and the next one is tried. */
  onFallback?: (info: { from: string; to: string; error: unknown }) => void
  /** A model started answering (called once per model call). */
  onModel?: (modelId: string) => void
}

// Parts that come before any real output; an error right after them still
// means the model never answered.
const LEADING_PARTS = new Set<LanguageModelV4StreamPart["type"]>([
  "stream-start",
  "response-metadata",
])

/**
 * How long a streamed cloud call may stay silent before its first real part.
 * Gemini sometimes accepts the request and then sends nothing (not even the
 * headers): without a limit the reply hangs until the route's maxDuration,
 * with no error, no fallback, and the request possibly still billed.
 */
export const FIRST_OUTPUT_TIMEOUT_MS = 20_000

/** A model sent no output in time; the call is aborted and counts as a failure. */
export class FirstOutputTimeoutError extends Error {
  constructor(modelId: string, ms: number) {
    super(`timeout: ${modelId} sent no output within ${ms} ms`)
    this.name = "FirstOutputTimeoutError"
  }
}

/**
 * One LanguageModel that tries each entry in order. It moves on only when a
 * model fails before producing output (HTTP error, bad key, quota, unknown
 * model, an error as the first stream part, or no first part within the
 * entry's `firstOutputTimeoutMs`); once output has started it never switches. The
 * model that worked is tried first on later calls (later tool steps of the
 * same reply).
 */
export function createFallbackModel(
  entries: FallbackEntry[],
  hooks: FallbackHooks = {}
): LanguageModelV4 {
  if (entries.length === 0) throw new Error("createFallbackModel needs at least one model")

  let start = 0

  const optionsFor = (index: number, options: LanguageModelV4CallOptions) => ({
    ...options,
    ...entries[index].callOptions,
  })

  async function attempt<T>(
    options: LanguageModelV4CallOptions,
    call: (index: number) => Promise<T>
  ): Promise<T> {
    let lastError: unknown
    for (let index = start; index < entries.length; index++) {
      try {
        const result = await call(index)
        start = index
        hooks.onModel?.(entries[index].model.modelId)
        return result
      } catch (error) {
        lastError = error
        const next = entries[index + 1]
        if (options.abortSignal?.aborted || !next) throw error
        hooks.onFallback?.({
          from: entries[index].model.modelId,
          to: next.model.modelId,
          error,
        })
      }
    }
    throw lastError
  }

  const primary = entries[0].model

  return {
    specificationVersion: "v4",
    provider: primary.provider,
    modelId: primary.modelId,
    get supportedUrls() {
      return entries[start].model.supportedUrls
    },

    doGenerate(options) {
      return attempt(options, (index) =>
        Promise.resolve(entries[index].model.doGenerate(optionsFor(index, options)))
      )
    },

    doStream(options) {
      return attempt(options, async (index) => {
        const { model: { modelId }, firstOutputTimeoutMs } = entries[index]

        // Aborts this call only (never the caller's signal) when the first
        // real part is late; the abort also cancels the provider request.
        const timeoutController = new AbortController()
        const abortSignal = options.abortSignal
          ? AbortSignal.any([options.abortSignal, timeoutController.signal])
          : timeoutController.signal
        let timer: ReturnType<typeof setTimeout> | undefined
        const timeout = new Promise<never>((_, reject) => {
          if (firstOutputTimeoutMs === undefined) return
          timer = setTimeout(() => {
            const error = new FirstOutputTimeoutError(modelId, firstOutputTimeoutMs)
            timeoutController.abort(error)
            reject(error)
          }, firstOutputTimeoutMs)
        })
        timeout.catch(() => {})

        let reader: ReadableStreamDefaultReader<LanguageModelV4StreamPart> | undefined
        let result: Awaited<ReturnType<LanguageModelV4["doStream"]>>
        // Hold the leading parts until the first real one shows up.
        const buffered: LanguageModelV4StreamPart[] = []
        let first: ReadableStreamReadResult<LanguageModelV4StreamPart>
        try {
          result = await Promise.race([
            entries[index].model.doStream({ ...optionsFor(index, options), abortSignal }),
            timeout,
          ])
          reader = result.stream.getReader()
          while (true) {
            first = await Promise.race([reader.read(), timeout])
            if (first.done || !LEADING_PARTS.has(first.value.type)) break
            buffered.push(first.value)
          }
        } catch (error) {
          reader?.cancel().catch(() => {})
          throw error
        } finally {
          clearTimeout(timer)
        }
        const source = reader

        if (!first.done && first.value.type === "error") {
          source.cancel().catch(() => {})
          throw first.value.error
        }
        if (!first.done) buffered.push(first.value)
        const finished = first.done

        const stream = new ReadableStream<LanguageModelV4StreamPart>({
          start(controller) {
            for (const part of buffered) controller.enqueue(part)
            if (finished) controller.close()
          },
          async pull(controller) {
            if (finished) return
            const { done, value } = await source.read()
            if (done) controller.close()
            else controller.enqueue(value)
          },
          cancel(reason) {
            return source.cancel(reason)
          },
        })

        return { ...result, stream }
      })
    },
  }
}
