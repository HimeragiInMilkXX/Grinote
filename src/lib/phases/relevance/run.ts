import "server-only";

import { generateText, NoObjectGeneratedError, NoOutputGeneratedError, Output } from "ai";
import { describeChatError } from "@/lib/ai/errors";
import { getModelWithFallback } from "@/lib/ai/provider";
import { getJourneyModelId } from "@/lib/journey/analyze";
import { parseLooseJson } from "@/lib/journey/analysis";
import { buildRelevancePrompt, RELEVANCE_SYSTEM_PROMPT, type RelevanceInput } from "./prompt";
import { modelRelevanceSchema, normalizeRelevance, type PhaseScore } from "./schema";

export type RelevanceRun = { ok: true; scores: PhaseScore[] } | { ok: false; message: string };

/** Scores phase drafts with the report-analysis model chain. Never throws. */
export async function runPhaseRelevance( input: RelevanceInput ): Promise<RelevanceRun> {

    const modelId = getJourneyModelId();
    const model = getModelWithFallback( modelId, { structured: true, localCallOptions: { temperature: 0 } } );
    const base = buildRelevancePrompt( input );
    let note = "";

    for( let attempt = 1; attempt <= 2; attempt++ ) {

        let raw: unknown;

        try {

            const result = await generateText( {
                model, system: RELEVANCE_SYSTEM_PROMPT, prompt: base + note,
                output: Output.object( { schema: modelRelevanceSchema } ),
                maxOutputTokens: 4096, maxRetries: 1, abortSignal: AbortSignal.timeout( 60_000 ),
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
                console.error( "[phase relevance] failed", modelId, error );
                return { ok: false, message: describeChatError( error, modelId ) };
            }

        }

        const scores = normalizeRelevance( raw, input.drafts.length );
        if( scores ) return { ok: true, scores };

        note = "\n\nYour previous answer could not be used. Return ONLY the JSON object with one result per draft index.";

    }

    return { ok: false, message: "AIの判定結果を読み取れませんでした。もう一度お試しください。" };

}
