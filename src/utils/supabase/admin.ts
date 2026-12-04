import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only client with the secret key (`SUPABASE_SECRET_KEY`, never `NEXT_PUBLIC_`).
 * Bypasses RLS: use it only for the account lookups in `src/lib/account/lookup.ts` and admin auth calls.
 */
export function createAdminClient(): SupabaseClient {

    const key = process.env.SUPABASE_SECRET_KEY;
    if( !key ) throw new Error( "server_config: SUPABASE_SECRET_KEY is not set" );

    return createClient( process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    } );

}

export function hasAdminKey(): boolean {

    return !!process.env.SUPABASE_SECRET_KEY;

}
