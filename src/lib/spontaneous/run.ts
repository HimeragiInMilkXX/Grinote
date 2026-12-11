import "server-only";

import { generateText, NoObjectGeneratedError, NoOutputGeneratedError, Output } from "ai";
import { describeChatError } from "@/lib/ai/errors";
import { getModelWithFallback } from "@/lib/ai/provider";
import { getJourneyModelId } from "@/lib/journey/analyze";
import { parseLooseJson } from "@/lib/journey/analysis";
import { buildRelevancePrompt, RELEVANCE_SYSTEM_PROMPT, type RelevancePromptInput } from "./prompt";
import { modelRelevanceSchema, normalizeRelevance } from "./relevance";

const TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 2;

export const RELEVANCE_INVALID_MESSAGE = "AIの判定結果を読み取れませんでした。もう一度お試しください。";

export type SpontaneousRelevanceRun =
    | { ok: true; model: string; result: { kind: "clarify"; questions: string[]; reason: string } | { kind: "verdict"; relevant: boolean; reason: string } }
    | { ok: false; model: string; message: string };

/**
 * Asks the report-analysis model chain whether a 単発タスク serves the project's final goal.
 * Same model chain and fallback as the report analysis (`temperature: 0` for local models only).
 * Never throws: provider errors and unusable output come back as `{ ok: false, message }`.
 */
export async function runSpontaneousRelevance( input: RelevancePromptInput ): Promise<SpontaneousRelevanceRun> {

    const selected = getJourneyModelId();
    // the model that really answered (a fallback when Gemini failed) is the one recorded
    let modelId = selected;

    const model = getModelWithFallback( selected, { structured: true, localCallOptions: { temperature: 0 }, onModel: id => { modelId = id; } } );
    const base = buildRelevancePrompt( input );

    let note = "";

    for( let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++ ) {

        let raw: unknown;

        try {

            const result = await generateText( {
                model,
                system: RELEVANCE_SYSTEM_PROMPT,
                prompt: base + note,
                output: Output.object( { schema: modelRelevanceSchema } ),
                maxOutputTokens: 2048,
                maxRetries: 1,
                abortSignal: AbortSignal.timeout( TIMEOUT_MS ),
            } );

            try {
                raw = result.output;
            } catch( outputError ) {
                if( !NoOutputGeneratedError.isInstance( outputError ) ) throw outputError;
                raw = parseLooseJson( result.text );
            }

        } catch( error ) {

            if( NoObjectGeneratedError.isInstance( error ) ) raw = parseLooseJson( error.text );
            else {
                console.error( "[spontaneous] relevance failed", modelId, error );
                return { ok: false, model: modelId, message: describeChatError( error, modelId ) };
            }

        }

        const normalized = normalizeRelevance( raw, { canClarify: input.canClarify } );

        if( normalized.kind !== "invalid" ) return { ok: true, model: modelId, result: normalized };

        console.warn( "[spontaneous] invalid relevance output", { attempt, reason: normalized.reason } );

        note = `\n\nYour previous answer could not be used (${normalized.reason}). Return ONLY the JSON object with decision, clarifying_questions and reason.`;

    }

    return { ok: false, model: modelId, message: RELEVANCE_INVALID_MESSAGE };

}
