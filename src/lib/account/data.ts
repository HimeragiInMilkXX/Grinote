import "server-only";

import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { OAUTH_PROVIDERS, type OAuthProvider } from "./config";
import {
    canChangeNow, effectiveNotificationEmail, hasPasswordIdentity, isVerifiedUser, linkedEmails,
    nextAllowedAt, oauthProviderOf, unlinkProblem, type CooldownKind, type LinkedEmail,
} from "./rules";
import type { AccountSecurityRow, ProfileRow, ProfileSummary } from "./types";

/** The signed-in user (one `getUser` per request). */
export const getCurrentUser = cache( async (): Promise<User | null> => {

    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user ?? null;

} );

/** The signed-in user's profile row, or null. */
export const getCurrentProfile = cache( async (): Promise<ProfileRow | null> => {

    const user = await getCurrentUser();
    if( !user ) return null;

    const supabase = await createClient();
    const { data, error } = await supabase.from( "profile" ).select( "*" ).eq( "user_id", user.id ).maybeSingle();
    if( error ) console.warn( "[account] profile", error.message );
    return ( data as ProfileRow | null ) ?? null;

} );

/** Username, photo and email for the app menu (never throws). */
export async function getProfileSummary(): Promise<ProfileSummary> {

    try {

        const [ user, profile ] = await Promise.all( [ getCurrentUser(), getCurrentProfile() ] );
        return { username: profile?.username ?? null, avatarUrl: profile?.avatar_url ?? null, email: user?.email ?? null };

    } catch {

        return { username: null, avatarUrl: null, email: null };

    }

}

export type Cooldown = { nextAt: string | null; allowed: boolean };

/** `unlinkProblem`: why 連携解除 is unavailable (null = it can be unlinked, or it isn't linked). */
export type ProviderLink = { linked: boolean; email: string | null; unlinkProblem: string | null };

export type AccountView = {
    userId: string;
    email: string | null;
    pendingEmail: string | null;
    emailConfirmed: boolean;
    verified: boolean;
    hasPassword: boolean;
    providers: Record<OAuthProvider, ProviderLink>;
    emails: LinkedEmail[];
    notificationEmail: string | null;
    profile: ProfileRow;
    cooldowns: Record<CooldownKind, Cooldown>;
};

function cooldown( kind: CooldownKind, last: string | null | undefined ): Cooldown {

    return { nextAt: nextAllowedAt( kind, last )?.toISOString() ?? null, allowed: canChangeNow( kind, last ) };

}

/** Everything /account shows. Null when signed out or the profile row is missing. */
export async function getAccountView(): Promise<AccountView | null> {

    const [ user, profile ] = await Promise.all( [ getCurrentUser(), getCurrentProfile() ] );
    if( !user || !profile ) return null;

    const supabase = await createClient();
    const { data: security } = await supabase.from( "account_security" ).select( "*" ).eq( "user_id", user.id ).maybeSingle<AccountSecurityRow>();

    const providers = Object.fromEntries( OAUTH_PROVIDERS.map( p => {

        const identity = ( user.identities ?? [] ).find( i => oauthProviderOf( i.provider ) === p );
        const email = identity?.identity_data?.email;
        return [ p, { linked: !!identity, email: typeof email === "string" ? email : null, unlinkProblem: identity ? unlinkProblem( user, p ) : null } ];

    } ) ) as Record<OAuthProvider, ProviderLink>;

    return {
        userId: user.id,
        email: user.email ?? null,
        pendingEmail: user.new_email ?? null,
        emailConfirmed: !!user.email_confirmed_at,
        verified: isVerifiedUser( user ),
        hasPassword: hasPasswordIdentity( user ),
        providers,
        emails: linkedEmails( user ),
        notificationEmail: effectiveNotificationEmail( profile.notification_email, user ),
        profile,
        cooldowns: {
            username: cooldown( "username", profile.username ? profile.username_changed_at : null ),
            email: cooldown( "email", security?.email_changed_at ),
            password: cooldown( "password", security?.password_changed_at ),
        },
    };

}

/** Password cooldown of the signed-in user (for /reset-password and the server action). */
export async function getPasswordCooldown(): Promise<Cooldown> {

    const user = await getCurrentUser();
    if( !user ) return { nextAt: null, allowed: true };

    const supabase = await createClient();
    const { data } = await supabase.from( "account_security" ).select( "password_changed_at" ).eq( "user_id", user.id ).maybeSingle();
    return cooldown( "password", data?.password_changed_at );

}
