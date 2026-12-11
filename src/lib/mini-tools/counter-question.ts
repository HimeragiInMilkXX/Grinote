/**
 * The code-forced counter question (MVP 8.9). When a report is submitted with a counter above 0, the
 * app asks what it counted before the model runs; the answer goes to the analysis as context.
 * It is stored as a normal clarification round tagged `topic: "counter"`.
 */

import type { MiniToolsUsage } from "./schema";

export const COUNTER_TOPIC = "counter";

export const COUNTER_QUESTION = ( n: number ) => `カウンターの値（${n}）は何を数えたものですか？`;

/** The part of a clarification entry these helpers read (kept structural: no import cycle with the journey code). */
interface TopicEntry { topic?: string; answer: string; skipped: boolean }

/**
 * Ask when the counter is above 0, the report has something in it (an empty report is submitted
 * as is), the counter was not asked about yet (an answer or a skip both count) and the user did
 * not already cut the questions short (`skip`).
 */
export function needsCounterQuestion(
    usage: Pick<MiniToolsUsage, "counter"> | null | undefined,
    clarifications: readonly Pick<TopicEntry, "topic">[],
    reportEmpty: boolean,
    skip: boolean
): boolean {

    if( skip || reportEmpty ) return false;
    if( !usage || usage.counter <= 0 ) return false;

    return !clarifications.some( c => c.topic === COUNTER_TOPIC );

}

/** What the user said the counter counted (null: not answered, skipped or empty). */
export function counterPurposeOf( clarifications: readonly TopicEntry[] ): string | null {

    const entry = clarifications.find( c => c.topic === COUNTER_TOPIC );
    if( !entry || entry.skipped ) return null;

    return entry.answer.trim() || null;

}
