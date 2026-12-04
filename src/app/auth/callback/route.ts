import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createActionClient } from "@/utils/supabase/actions";
import { conflictingIdentities, deleteUserAsAdmin } from "@/lib/account/lookup";
import { oauthProviderOf, safeNextPath } from "@/lib/account/rules";

/** A just-created OAuth user (one identity, created in the last few minutes). */
function isFreshOAuthUser( user: { created_at: string; identities?: readonly unknown[] } ): boolean {

    return ( user.identities ?? [] ).length === 1 && Date.now() - new Date( user.created_at ).getTime() < 10 * 60 * 1000;

}

/**
 * Return of Google / X sign-in and of `linkIdentity` (`?link=google|x`).
 * After the code exchange, an identity whose email already belongs to another account is undone:
 * a linked one is unlinked, a just-created user is deleted. (An email equal to an existing account's
 * address is linked into that account by Supabase's automatic linking, so it never reaches here as a new user.)
 */
export async function GET( request: NextRequest ) {

    const params = request.nextUrl.searchParams;
    const linking = params.get( "link" );
    const home = safeNextPath( params.get( "from" ), linking ? "/account" : "/login" );
    const next = safeNextPath( params.get( "next" ), linking ? "/account" : "/dashboard" );

    const providerError = params.get( "error_code" ) ?? params.get( "error" );
    if( providerError ) {

        console.warn( "[auth] oauth callback", providerError, params.get( "error_description" ) );
        redirect( `${home}?error=${encodeURIComponent( providerError === "access_denied" ? "oauth" : providerError )}` );

    }

    const code = params.get( "code" );
    if( !code ) redirect( `${home}?error=oauth` );

    const supabase = await createActionClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession( code );

    if( error || !data.user ) {

        console.warn( "[auth] exchangeCodeForSession", error?.code, error?.message );
        redirect( `${home}?error=${encodeURIComponent( error?.code ?? "oauth" )}` );

    }

    const user = data.user;
    let conflicts: Awaited<ReturnType<typeof conflictingIdentities>> = [];

    try {

        conflicts = await conflictingIdentities( user );

    } catch( e ) {

        // Without the secret key the check can't run: keep the sign-in, but say so in the log
        console.error( "[auth] identity email check", e );

    }

    if( conflicts.length > 0 ) {

        if( linking ) {

            for( const identity of conflicts.filter( i => oauthProviderOf( i.provider ) === oauthProviderOf( linking ) ) ) {

                const { error: unlinkError } = await supabase.auth.unlinkIdentity( identity );
                if( unlinkError ) console.error( "[auth] unlink conflicting identity", unlinkError.message );

            }
            redirect( `${home}?error=email_taken` );

        }

        if( isFreshOAuthUser( user ) ) {

            await supabase.auth.signOut();
            try { await deleteUserAsAdmin( user.id ); } catch( e ) { console.error( "[auth] delete conflicting user", e ); }
            redirect( "/login?error=email_taken" );

        }

    }

    redirect( next );

}
