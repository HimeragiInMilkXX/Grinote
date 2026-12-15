# Report: AI assistant timeouts on Gemini 4 Hydrogen (2026-12-15)

## Summary
- **Root cause: Google's side, not Grinote.** `gemini-4-hydrogen` is overloaded today. It either answers `503 UNAVAILABLE` ("This model is currently experiencing high demand") within about 1–2 s, or it accepts the request and stays silent (no headers) for 45–60 s. The 9.1 release changed no AI dependencies or model code.
- **Why it looked like a silent hang in Grinote:** the fallback chain moved on only when Gemini *threw*. A silent Gemini was never treated as a failure, so the reply waited until Vercel killed the function at 60 s (`maxDuration`), with no error chunk. In production the fallback targets (Ollama at `localhost:11434`) don't exist either, and the AI SDK retried the whole chain twice (3 Gemini requests per message).
- **Fix (uncommitted):** a streamed Gemini call with no output within 20 s is aborted (which also cancels the HTTP request) and the next model is tried. SDK retries are off for the chat route. Verified on localhost: the assistant answers again through the local fallback.

## Evidence
1. **Official status page** (aistudio.google.com/status, all tiers): "All Systems Operational". The status page did not show the problem. Third-party reports mention earlier Gemini 4 outages (Dec 3 Neon/Hydrogen, Dec 7 Carbon), not today's.
2. **CLI check** (your PowerShell run, no Grinote code involved):
   - Model info: `models/gemini-4-hydrogen` exists (version 3.0). The key works (the model list loads).
   - `generateContent` "Reply with: ok": **failed after 60 s**, connection closed by the server.
   - `streamGenerateContent` + `includeThoughts` (what the app sends): **HTTP 200 after 46 s** for the word "ok" (41 prompt tokens, 38 thought tokens). It is billed even though it is too slow to be useful.
   - Local Ollama: running (`gpt-oss:20b`, `gemma4:12b`, `qwen3.5:9b`, …).
3. **Vercel production logs** (`grinote`, last hour, Hobby plan keeps 1 h):
   - Several `POST /api/chat` requests ended in `Vercel Runtime Timeout Error: Task timed out after 60 seconds` with no fallback log (a silent Gemini).
   - One request: Gemini `503 high demand` → `gpt-oss:20b` / `qwen3.5:9b` `ECONNREFUSED 127.0.0.1:11434` (Ollama isn't reachable from Vercel), retried by the SDK, then the 60 s timeout.
4. **Dev server after the fix:**
   - Message 1: `[ai] fallback gemini-4-hydrogen → gpt-oss:20b FirstOutputTimeoutError … 20000 ms`. The reply arrived in about 45 s (this first run also cut the loading `gpt-oss`; fixed below).
   - Message 2: Gemini `503 high demand` in 1.5 s → `gpt-oss:20b` answered 「了解」 with the note 「選択したモデルが使えなかったため、GPT-OSS 20B（予備）で回答しました。」.
   - A local reproduction with mock models showed the "all models fail" path closes the response with an error in about 6 s, so the 60 s hang came only from the silent model.
   - Gemini calls used in testing: 2 CLI generate calls + 2 chat messages (no SDK retries) ≈ 4–6 of the 15 budget.

## Code changes (uncommitted)
- `src/lib/ai/fallback.ts`: `FallbackEntry.firstOutputTimeoutMs` (opt-in per model), `FIRST_OUTPUT_TIMEOUT_MS = 20_000`, `FirstOutputTimeoutError`. The call gets its own `AbortController` combined with the caller's signal, so a timeout aborts that provider request only. The caller's abort still means "no fallback", and once output has started nothing changes.
- `src/lib/ai/provider.ts`: `getModelWithFallback` sets the timeout for Gemini entries only. Local models get no limit, because they can take more than 20 s to load into memory and cost nothing.
- `src/app/api/chat/route.ts`: `maxRetries: 0`. The fallback chain already handles failing models; SDK retries reran the whole chain (Gemini 3×, and with the timeout up to 3 × 20 s, past `maxDuration`).
- Tests: `fallback.test.ts` (silent model falls back and its signal is aborted; last silent model throws the timeout; started stream and caller signal are untouched; an entry without a limit waits), `errors.test.ts` (the timeout maps to 「応答がタイムアウトしました。もう一度お試しください。」). `npm test` for `src/lib/ai`: 33 passed. `npx tsc --noEmit`: clean.

## What this does and doesn't fix
- **Fixed:** the assistant drawer no longer hangs on a silent Gemini. Locally it falls back to Ollama. Hung Gemini requests are cancelled after 20 s instead of running to 60 s, with no retries.
- **Production, still broken while Gemini is overloaded:** Vercel can't reach Ollama (`AI_BASE_URL` there resolves to `localhost:11434`), so after the 20 s timeout the user gets an error (currently the 「AIサーバーに接続できません…Ollama…」 message, because the last error is the refused Ollama connection) instead of a reply. That's still better than a 60 s silent hang, but no reply comes until Gemini recovers or production uses another model.
- **Not covered:** non-streamed Gemini calls (`generateText`: task report analysis, phase scoring / judge, phase summary, timer suggestion, spontaneous check, material inspect). They already stop at their own 45–60 s limit, so they don't hang forever, but a silent Gemini uses the whole limit and they don't fall back. A per-call timeout for `doGenerate` needs a longer limit (structured output with thinking can legitimately take 20–40 s), so it was left out.

## What's left for you
1. **Commit and deploy** the change (left uncommitted, as asked).
2. **Choose a model for production while Hydrogen is overloaded** (your decision, `src/lib/ai/models.ts`). Your key can use, for example, `gemini-4-carbon`, `gemini-4-neon`, `gemini-4-argon`, `gemini-3.8-flash`, `gemini-3.5-flash`, `gemini-flash-latest`. None of them were tested; one short CLI call each would show which respond quickly. Options: add one as a cloud fallback in `FALLBACK_MODEL_IDS` (best for production, where Ollama is unreachable), or switch the default.
3. **Credit drain:** the CLI showed Google bills slow but completed requests (the 46 s "ok"). With the fix, Grinote cancels after 20 s and doesn't retry, but whether a cancelled request is billed is up to Google. Check usage in AI Studio after deploying.
4. **Production fallback config:** `AI_BASE_URL` on Vercel points at `localhost:11434`, which can never work there. Either set it to a reachable Ollama server or remove the local fallbacks in production (a cloud model fallback, item 2, is simpler).

## Unrelated finding (security)
`next dev` logs Server Function calls with their arguments, so the `login` action printed the identifier **and the password in plain text** in the dev server log. Dev only, but the log is visible to tools and anyone who sees the terminal. Fix: `logging: { serverFunctions: false }` in `next.config.ts` (Next 16 docs: `next-config-js/logging`). Consider changing that password, since it has appeared in a log.

## Update: cloud backups added (approved)
CLI test of backups (same streamed request as the app): `gemini-3.5-flash` 2.0 s, `gemini-3.8-flash` 2.8 s, `gemini-4-carbon` 4.9 s, all HTTP 200 and correct. Hydrogen took 46-60 s.
- `src/lib/ai/models.ts`: added `gemini-3.8-flash` and `gemini-3.5-flash` to `MODELS` (they also show in the picker) and put them first in `FALLBACK_MODEL_IDS`, ahead of the Ollama models.
- `src/lib/ai/provider.ts`: without `GEMINI_API_KEY` the chain drops the Gemini entries.
- Dev check: Hydrogen silent for 20 s, then `gemini-3.8-flash` answered. `npm test` 583 passed, `tsc` clean.
- On Vercel this fixes the reply while Hydrogen is slow (item 2 of "What's left for you" is done; items 1, 3, 4 remain, and item 4 matters less now). Total Gemini calls used: about 10-11 of 15.
