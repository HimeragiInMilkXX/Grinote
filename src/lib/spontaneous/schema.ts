/**
 * 単発タスク (MVP 8.8): a one-time task the user defines on the spot, without a tree node.
 * The form follows the one-time node rules (`nodeDetailsFormSchema`): name required, description
 * optional, time limit optional (2 minutes to 10 hours), but no loop and no colours.
 *
 * `records.spontaneous` holds the snapshot below (the record has no node, so this *is* the task).
 */

import z from "zod/v4";
import type { DurationObject } from "@/types/global";
import { durationObjectToInterval } from "@/utils/utils";

export const SPONTANEOUS_LIMITS = {
    nameMax: 100,
    descriptionMax: 1000,
    minSeconds: 120,
    maxSeconds: 10 * 3600,
} as const;

const durationSeconds = ( d: DurationObject ) => d.hours * 3600 + d.minutes * 60 + d.seconds;

export const spontaneousFormSchema = z.object( {

    task_name: z.string().trim().min( 1, "タスク名を入力してください" ).max( SPONTANEOUS_LIMITS.nameMax, `タスク名は${SPONTANEOUS_LIMITS.nameMax}文字以内で入力してください` ),
    description: z.string().max( SPONTANEOUS_LIMITS.descriptionMax, `説明は${SPONTANEOUS_LIMITS.descriptionMax}文字以内で入力してください` ).optional(),

    time_limit: z.object( {
        hours: z.number().min( 0, "時間は0以上で指定してください" ).max( 10, "時間は10以下で指定してください" ),
        minutes: z.number().min( 0, "分は0以上で指定してください" ).max( 59, "分は59以下で指定してください" ),
        seconds: z.number().min( 0, "秒は0以上で指定してください" ).max( 59, "秒は59以下で指定してください" ),
    } ).refine(
        val => durationSeconds( val ) >= SPONTANEOUS_LIMITS.minSeconds,
        { message: "制限時間は2分以上で指定してください" }
    ).refine(
        val => durationSeconds( val ) <= SPONTANEOUS_LIMITS.maxSeconds,
        { message: "制限時間は10時間以内で指定してください" }
    ).optional(),

} );

export type SpontaneousDraft = z.infer<typeof spontaneousFormSchema>;

export interface PrecheckClarification {
    question: string;
    answer: string;
}

/** The AI's pre-start verdict, kept on the record. */
export interface SpontaneousPrecheck {
    reason: string;
    clarifications: PrecheckClarification[];
    model: string;
    at: string;
}

export interface SpontaneousRejection {
    reason: string;
    model: string;
    at: string;
}

/** What `records.spontaneous` stores. */
export interface SpontaneousSnapshot {
    task_name: string;
    description: string | null;
    /** Postgres interval text ("HH:MM:SS"), null = no time limit */
    time_limit: string | null;
    precheck: SpontaneousPrecheck;
    rejected?: SpontaneousRejection;
}

/** The draft as stored (name and description trimmed, an empty description becomes null). */
export function normalizeDraft( draft: SpontaneousDraft ): { task_name: string; description: string | null; time_limit: string | null } {

    const description = ( draft.description ?? "" ).trim();

    return {
        task_name: draft.task_name.trim(),
        description: description || null,
        time_limit: draft.time_limit ? durationObjectToInterval( draft.time_limit ) : null,
    };

}

export function toSnapshot( draft: SpontaneousDraft, precheck: SpontaneousPrecheck ): SpontaneousSnapshot {

    return { ...normalizeDraft( draft ), precheck };

}

const isRecord = ( v: unknown ): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray( v );
const str = ( v: unknown ) => typeof v === "string" ? v : "";

/** Tolerant reader for `records.spontaneous` (null when it isn't a 単発 snapshot). */
export function asSpontaneous( raw: unknown ): SpontaneousSnapshot | null {

    if( !isRecord( raw ) ) return null;

    const name = str( raw.task_name ).trim();
    if( !name ) return null;

    const pre = isRecord( raw.precheck ) ? raw.precheck : {};
    const rejected = isRecord( raw.rejected ) ? raw.rejected : null;

    return {
        task_name: name,
        description: str( raw.description ).trim() || null,
        time_limit: str( raw.time_limit ) || null,
        precheck: {
            reason: str( pre.reason ),
            clarifications: Array.isArray( pre.clarifications )
                ? pre.clarifications.filter( isRecord ).map( c => ( { question: str( c.question ), answer: str( c.answer ) } ) )
                : [],
            model: str( pre.model ),
            at: str( pre.at ),
        },
        ...( rejected ? { rejected: { reason: str( rejected.reason ), model: str( rejected.model ), at: str( rejected.at ) } } : {} ),
    };

}
