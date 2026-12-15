/**
 * Generic HMAC-SHA256 signed tokens (`base64url(json).base64url(hmac)`), shared by the 単発タスク pre-check
 * and the phase approvals. Server code only. The payload carries its own `exp` (ms since epoch).
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export type TokenFailure = "format" | "signature" | "expired";

const b64 = ( buf: Buffer | string ) => Buffer.from( buf ).toString( "base64url" );

const sign = ( body: string, secret: string ) => createHmac( "sha256", secret ).update( body ).digest();

/** A signing key derived from the server-only secret key, separated by `purpose`. Throws when it isn't configured. */
export function deriveSecret( purpose: string ): string {

    const secret = process.env.SUPABASE_SECRET_KEY?.trim();
    if( !secret ) throw new Error( "SUPABASE_SECRET_KEY is not set" );

    return createHmac( "sha256", secret ).update( purpose ).digest( "hex" );

}

export function signPayload<T extends { exp: number }>( payload: T, secret: string ): string {

    const body = b64( JSON.stringify( payload ) );

    return `${body}.${b64( sign( body, secret ) )}`;

}

export function verifyPayload<T extends { exp: number }>( token: unknown, secret: string, now: number = Date.now() ): { ok: true; payload: T } | { ok: false; reason: TokenFailure } {

    if( typeof token !== "string" ) return { ok: false, reason: "format" };

    const parts = token.split( "." );
    if( parts.length !== 2 || !parts[ 0 ] || !parts[ 1 ] ) return { ok: false, reason: "format" };

    const [ body, signature ] = parts;

    const given = Buffer.from( signature, "base64url" );
    const expected = sign( body, secret );

    if( given.length !== expected.length || !timingSafeEqual( given, expected ) ) return { ok: false, reason: "signature" };

    let payload: T;

    try {
        payload = JSON.parse( Buffer.from( body, "base64url" ).toString( "utf8" ) ) as T;
    } catch {
        return { ok: false, reason: "format" };
    }

    if( !payload || typeof payload.exp !== "number" ) return { ok: false, reason: "format" };
    if( now > payload.exp ) return { ok: false, reason: "expired" };

    return { ok: true, payload };

}
