import "server-only";

import { generateText, NoObjectGeneratedError, NoOutputGeneratedError, Output } from "ai";
import { describeChatError } from "@/lib/ai/errors";
import { getModelWithFallback } from "@/lib/ai/provider";
import { getJourneyModelId } from "@/lib/journey/analyze";
import { parseLooseJson } from "@/lib/journey/analysis";
import { buildJudgePrompt, JUDGE_SYSTEM_PROMPT, type JudgeInput } from "./prompt";
import { modelJudgeSchema, normalizeJudgement, type PhaseJudgement } from "./schema";

export type JudgeRun = { ok: true; judgement: PhaseJudgement } | { ok: false; message: string };

/** Judges a phase transition with the report-analysis model chain. Never throws. */
export async function runTransitionJudge( input: JudgeInput ): Promise<JudgeRun> {

    const modelId = getJourneyModelId();
    const model = getModelWithFallback( modelId, { structured: true, localCallOptions: { temperature: 0 } } );
    const base = buildJudgePrompt( input );
    let note = "";

    for( let attempt = 1; attempt <= 2; attempt++ ) {

        let raw: unknown;

        try {

            const result = await generateText( {
                model, system: JUDGE_SYSTEM_PROMPT, prompt: base + note,
                output: Output.object( { schema: modelJudgeSchema } ),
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
                console.error( "[phase judge] failed", modelId, error );
                return { ok: false, message: describeChatError( error, modelId ) };
            }

        }

        const judgement = normalizeJudgement( raw );
        if( judgement ) return { ok: true, judgement };

        note = "\n\nYour previous answer could not be used. Return ONLY the JSON object with accepted, reason, missing and suggestions.";

    }

    return { ok: false, message: "AIの判定結果を読み取れませんでした。もう一度お試しください。" };

}
