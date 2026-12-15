/**
 * Signed pre-check pass for a 単発タスク. The pre-start AI check (`checkSpontaneousTask`) hands out
 * this token when the task is relevant; `startSpontaneousTask` refuses to run without a valid one,
 * so the start action can't be called directly with a task nobody checked. The token binds
 * project, active phase, user and the exact draft, expires after 30 minutes, and carries the pre-check result
 * (reason, answered questions, model) that is stored on the record.
 *
 * HMAC-SHA256 with a key derived from the server-only SUPABASE_SECRET_KEY. Server code only.
 */

import { createHash } from "node:crypto";
import { deriveSecret, signPayload, verifyPayload } from "@/lib/security/signed-token";
import type { SpontaneousPrecheck } from "./schema";

export const PRECHECK_TOKEN_TTL_MS = 30 * 60_000;

export interface PrecheckTokenSubject {
    projectId: string;
    phaseId: string;
    userId: string;
    /** `draftHash` of the normalized draft */
    draftHash: string;
}

interface TokenPayload extends PrecheckTokenSubject {
    /** expiry, ms since epoch */
    exp: number;
    precheck: SpontaneousPrecheck;
}

export type TokenCheck =
    | { ok: true; precheck: SpontaneousPrecheck }
    | { ok: false; reason: "format" | "signature" | "expired" | "mismatch" };

/** Hash of what the user is about to start (name, description, time limit). */
export function draftHash( draft: { task_name: string; description: string | null; time_limit: string | null } ): string {

    return createHash( "sha256" ).update( JSON.stringify( [ draft.task_name, draft.description ?? "", draft.time_limit ?? "" ] ) ).digest( "hex" );

}

/** The signing key, derived from the server-only secret key. Throws when it isn't configured. */
export function precheckSecret(): string {

    return deriveSecret( "grinote:spontaneous-precheck:v1" );

}

export function signPrecheckToken( subject: PrecheckTokenSubject, precheck: SpontaneousPrecheck, secret: string, now: number = Date.now() ): string {

    const payload: TokenPayload = { ...subject, exp: now + PRECHECK_TOKEN_TTL_MS, precheck };

    return signPayload( payload, secret );

}

export function verifyPrecheckToken( token: unknown, subject: PrecheckTokenSubject, secret: string, now: number = Date.now() ): TokenCheck {

    const checked = verifyPayload<TokenPayload>( token, secret, now );
    if( !checked.ok ) return checked;

    const payload = checked.payload;
    if( !payload.precheck ) return { ok: false, reason: "format" };

    if( payload.projectId !== subject.projectId || payload.phaseId !== subject.phaseId || payload.userId !== subject.userId || payload.draftHash !== subject.draftHash ) return { ok: false, reason: "mismatch" };

    return { ok: true, precheck: payload.precheck };

}
