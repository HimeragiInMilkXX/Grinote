import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { isVerifiedUser, isVerifyExemptPath } from "@/lib/account/rules";

/**
 * Refreshes the Supabase session on every request, and holds a signed-in but unverified user
 * at /verify: page loads are redirected, any other request (server actions, /api) gets 403.
 */
export async function updateSession( request: NextRequest ) {

    const response = NextResponse.next( { request: { headers: request.headers } } );

    const supabase = createServerClient(

        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,

        {

            cookies: {

                getAll() {
                    return request.cookies.getAll().map( ( { name, value } ) => ( { name, value } ) )
                },

                setAll(cookies) {
                    cookies.forEach(({ name, value, options }) =>
                        response.cookies.set(name, value, options)
                    )
                },

            },

        }

    )

    const { data: { user } } = await supabase.auth.getUser()

    const { pathname } = request.nextUrl;

    if( user && !isVerifiedUser( user ) && !isVerifyExemptPath( pathname ) ) {

        const blocked = request.method === "GET" || request.method === "HEAD"
            ? NextResponse.redirect( new URL( "/verify", request.url ) )
            : NextResponse.json( { error: "email_unverified" }, { status: 403 } );

        // Keep a refreshed session
        response.cookies.getAll().forEach( c => blocked.cookies.set( c ) );
        return blocked;

    }

    return response;

}
