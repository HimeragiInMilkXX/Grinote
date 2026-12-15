import { z } from "zod";
import type { PhaseDraft } from "../types";
import { PASS } from "./config";

export const modelRelevanceSchema = z.object({
    results: z.array(z.object({
        index: z.number().int().min(0).describe("Index of the draft this result is for (0-based, as given)."),
        relevance: z.number().describe("0-40. How directly the phase moves the user's dream forward."),
        roadmap_fit: z.number().describe("0-30. Fit with the existing roadmap: order, no duplication, sensible next step."),
        clarity: z.number().describe("0-30. Concrete objective and checkable completion criteria; not vague filler."),
        advice: z.string().describe("Short Japanese advice on how to improve the draft (what to make concrete)."),
        issues: z.array(z.string()).describe("Short Japanese list of problems found; empty when none."),
    })),
});

export type PhaseScore = {
    index: number;
    score: number;
    relevance: number;
    roadmap_fit: number;
    clarity: number;
    advice: string;
    issues: string[];
    passed: boolean;
};

const clamp = ( value: unknown, max: number ) => {
    const n = typeof value === "number" && Number.isFinite( value ) ? value : 0;
    return Math.round( Math.min( max, Math.max( 0, n ) ) );
};

/** Clamps the parts and sums them in code. Returns null unless every draft has exactly one result. */
export function normalizeRelevance( raw: unknown, draftCount: number ): PhaseScore[] | null {

    const parsed = modelRelevanceSchema.safeParse( raw );
    if( !parsed.success ) return null;

    const byIndex = new Map<number, PhaseScore>();

    for( const item of parsed.data.results ) {

        if( item.index >= draftCount || byIndex.has( item.index ) ) continue;

        const relevance = clamp( item.relevance, 40 );
        const roadmap_fit = clamp( item.roadmap_fit, 30 );
        const clarity = clamp( item.clarity, 30 );
        const score = relevance + roadmap_fit + clarity;

        byIndex.set( item.index, {
            index: item.index, score, relevance, roadmap_fit, clarity,
            advice: item.advice.trim().slice( 0, 800 ),
            issues: item.issues.map( text => text.trim().slice( 0, 300 ) ).filter( Boolean ).slice( 0, 6 ),
            passed: score >= PASS,
        } );

    }

    if( byIndex.size !== draftCount ) return null;

    return Array.from( { length: draftCount }, ( _, index ) => byIndex.get( index )! );

}

export type ScoredDraft = { draft: PhaseDraft; score: PhaseScore };
