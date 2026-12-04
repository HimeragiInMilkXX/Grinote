import "server-only";

import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "@/utils/supabase/admin";
import { oauthProviderOf } from "./rules";

/**
 * Lookups across all users through RPCs only the service role can run
 * (`account_login_email`, `account_email_in_use`, `account_username_available`).
 * Results stay on the server: never send an email found here to the browser.
 */

export async function findLoginEmail( username: string ): Promise<string | null> {

    const { data, error } = await createAdminClient().rpc( "account_login_email", { p_username: username } );
    if( error ) throw error;
    return typeof data === "string" ? data : null;

}

export async function isEmailInUse( email: string, excludeUserId?: string ): Promise<boolean> {

    const { data, error } = await createAdminClient().rpc( "account_email_in_use", { p_email: email, p_exclude: excludeUserId ?? null } );
    if( error ) throw error;
    return data === true;

}

export async function isUsernameAvailable( username: string, excludeUserId?: string ): Promise<boolean> {

    const { data, error } = await createAdminClient().rpc( "account_username_available", { p_username: username, p_exclude: excludeUserId ?? null } );
    if( error ) throw error;
    return data === true;

}

/** Google / X identities of the user whose email already belongs to another account. */
export async function conflictingIdentities( user: User ) {

    const out: NonNullable<User[ "identities" ]> = [];

    for( const identity of user.identities ?? [] ) {

        if( !oauthProviderOf( identity.provider ) ) continue;
        const email = identity.identity_data?.email;
        if( typeof email === "string" && email && await isEmailInUse( email, user.id ) ) out.push( identity );

    }

    return out;

}

/** Deletes a user (only for a just-created OAuth user whose email belongs to another account). */
export async function deleteUserAsAdmin( userId: string ): Promise<void> {

    const { error } = await createAdminClient().auth.admin.deleteUser( userId );
    if( error ) throw error;

}
