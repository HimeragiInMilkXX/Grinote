import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createActionClient } from "@/utils/supabase/actions";
import { safeNextPath } from "@/lib/account/rules";

/**
 * Landing of every Supabase Auth email. Two link styles:
 * - our templates (scripts/supabase-auth-config.ps1): `?token_hash=…&type=email|signup|recovery|email_change`.
 *   `verifyOtp` works in any browser (no PKCE verifier needed) and signs the user in.
 * - Supabase's default templates (`{{ .ConfirmationURL }}`): Supabase verifies, then sends the browser here
 *   with `?code=…` and the `next` we passed in `emailRedirectTo` / `redirectTo`. The code exchange needs the
 *   PKCE cookie, so it works only in the browser that asked for the email.
 */
const TYPES: readonly EmailOtpType[] = [ "email", "signup", "recovery", "email_change", "invite", "magiclink" ];

export async function GET( request: NextRequest ) {

    const params = request.nextUrl.searchParams;
    const tokenHash = params.get( "token_hash" );
    const type = params.get( "type" ) as EmailOtpType | null;
    const code = params.get( "code" );
    const next = safeNextPath( params.get( "next" ), "/dashboard" );

    const supabase = await createActionClient();

    if( !tokenHash && code ) {

        const { error } = await supabase.auth.exchangeCodeForSession( code );
        if( error ) {

            console.warn( "[auth] confirm code exchange", error.code, error.message );
            redirect( "/login?error=link" );

        }
        redirect( next );

    }

    if( params.get( "error_code" ) ) {

        console.warn( "[auth] confirm link", params.get( "error_code" ), params.get( "error_description" ) );
        redirect( `/login?error=${params.get( "error_code" ) === "otp_expired" ? "otp_expired" : "link"}` );

    }

    if( !tokenHash || !type || !TYPES.includes( type ) ) redirect( "/login?error=link" );

    const { data, error } = await supabase.auth.verifyOtp( { token_hash: tokenHash, type } );

    if( error ) {

        console.warn( "[auth] verifyOtp", type, error.code, error.message );
        redirect( type === "email_change" ? "/account?error=link" : "/login?error=link" );

    }

    switch( type ) {

        case "recovery": redirect( "/reset-password" );
        // With secure email change both addresses must confirm; until then new_email is still pending
        case "email_change": redirect( data.user?.new_email ? "/account?email=half" : "/account?email=updated" );
        default: redirect( "/dashboard" );

    }

}
