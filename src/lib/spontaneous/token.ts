/**
 * Signed pre-check pass for a 単発タスク. The pre-start AI check (`checkSpontaneousTask`) hands out
 * this token when the task is relevant; `startSpontaneousTask` refuses to run without a valid one,
 * so the start action can't be called directly with a task nobody checked. The token binds
 * project, active phase, user and the exact draft, expires after 30 minutes, and carries the pre-check result
 * (reason, answered questions, model) that is stored on the record.
 *
 * HMAC-SHA256 with a key derived from the server-only SUPABASE_SECRET_KEY. Server code only.
 */

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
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

    const secret = process.env.SUPABASE_SECRET_KEY?.trim();
    if( !secret ) throw new Error( "SUPABASE_SECRET_KEY is not set" );

    return createHmac( "sha256", secret ).update( "grinote:spontaneous-precheck:v1" ).digest( "hex" );

}

const b64 = ( buf: Buffer | string ) => Buffer.from( buf ).toString( "base64url" );

const sign = ( body: string, secret: string ) => createHmac( "sha256", secret ).update( body ).digest();

export function signPrecheckToken( subject: PrecheckTokenSubject, precheck: SpontaneousPrecheck, secret: string, now: number = Date.now() ): string {

    const payload: TokenPayload = { ...subject, exp: now + PRECHECK_TOKEN_TTL_MS, precheck };
    const body = b64( JSON.stringify( payload ) );

    return `${body}.${b64( sign( body, secret ) )}`;

}

export function verifyPrecheckToken( token: unknown, subject: PrecheckTokenSubject, secret: string, now: number = Date.now() ): TokenCheck {

    if( typeof token !== "string" ) return { ok: false, reason: "format" };

    const parts = token.split( "." );
    if( parts.length !== 2 || !parts[ 0 ] || !parts[ 1 ] ) return { ok: false, reason: "format" };

    const [ body, signature ] = parts;

    const given = Buffer.from( signature, "base64url" );
    const expected = sign( body, secret );

    if( given.length !== expected.length || !timingSafeEqual( given, expected ) ) return { ok: false, reason: "signature" };

    let payload: TokenPayload;

    try {
        payload = JSON.parse( Buffer.from( body, "base64url" ).toString( "utf8" ) ) as TokenPayload;
    } catch {
        return { ok: false, reason: "format" };
    }

    if( !payload || typeof payload.exp !== "number" || !payload.precheck ) return { ok: false, reason: "format" };
    if( now > payload.exp ) return { ok: false, reason: "expired" };

    if( payload.projectId !== subject.projectId || payload.phaseId !== subject.phaseId || payload.userId !== subject.userId || payload.draftHash !== subject.draftHash ) return { ok: false, reason: "mismatch" };

    return { ok: true, precheck: payload.precheck };

}
