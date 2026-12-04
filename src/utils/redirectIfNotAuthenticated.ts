import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { getCurrentProfile, getCurrentUser } from "@/lib/account/data";
import { accountGate } from "@/lib/account/rules";

/**
 * Guard of every app page: signed in → verified (/verify) → has a username (/welcome).
 * `path` is where a signed-out visitor goes.
 */
export async function redirectIfNotAuthenticated( path = "/login" ): Promise<User> {

    const [ user, profile ] = await Promise.all( [ getCurrentUser(), getCurrentProfile() ] );

    switch( accountGate( user, profile?.username ) ) {

        case "login": redirect( path );
        case "verify": redirect( "/verify" );
        case "welcome": redirect( "/welcome" );
        case "ok": return user!;

    }

}
