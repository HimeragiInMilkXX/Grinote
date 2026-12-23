import { ACCOUNT_CONFIG, OAUTH_PROVIDERS, type OAuthProvider } from "./config";

/** Same as the `profile_username_format` CHECK: never contains `@`, so login can tell it from an email. */
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

export type CooldownKind = keyof typeof ACCOUNT_CONFIG.cooldowns;

/** The parts of a Supabase `User` these rules read (kept structural so tests don't need a full user). */
export type AuthUserLike = {
    email?: string | null;
    email_confirmed_at?: string | null;
    new_email?: string | null;
    identities?: readonly { provider: string; identity_data?: Record<string, unknown> | null; }[] | null;
    app_metadata?: { provider?: string; providers?: readonly string[] } | null;
};

/** A login identifier with `@` is an email; otherwise a username. */
export function isEmailIdentifier( identifier: string ): boolean {

    return identifier.includes( "@" );

}

/** `x` for the legacy `twitter` provider too; null for anything that isn't Google / X. */
export function oauthProviderOf( provider: string ): OAuthProvider | null {

    if( provider === "twitter" ) return "x";
    return ( OAUTH_PROVIDERS as readonly string[] ).includes( provider ) ? provider as OAuthProvider : null;

}

/** Providers the user has, from the identities (or `app_metadata.providers` when identities are missing). */
export function userProviders( user: AuthUserLike ): string[] {

    const fromIdentities = ( user.identities ?? [] ).map( i => i.provider );
    const list = fromIdentities.length > 0 ? fromIdentities : [ ...( user.app_metadata?.providers ?? [] ) ];
    return [ ...new Set( list.map( p => oauthProviderOf( p ) ?? p ) ) ];

}

/** Linked Google / X providers. */
export function linkedOAuthProviders( user: AuthUserLike ): OAuthProvider[] {

    return userProviders( user ).map( oauthProviderOf ).filter( ( p ): p is OAuthProvider => p !== null );

}

/** Verified = the email was confirmed, or a Google / X identity is linked (the provider vouches for it). */
export function isVerifiedUser( user: AuthUserLike ): boolean {

    if( user.email_confirmed_at ) return true;
    return linkedOAuthProviders( user ).length > 0;

}

/** Whether the user can sign in with a password (has the `email` identity). */
export function hasPasswordIdentity( user: AuthUserLike ): boolean {

    return userProviders( user ).includes( "email" );

}

export type LinkedEmail = { email: string; sources: string[] };

/** Every distinct email of the user (main address first, then identity emails), lowercased for comparison. */
export function linkedEmails( user: AuthUserLike ): LinkedEmail[] {

    const out: LinkedEmail[] = [];
    const add = ( raw: unknown, source: string ) => {

        if( typeof raw !== "string" || !raw.includes( "@" ) ) return;
        const email = raw.trim();
        const found = out.find( e => e.email.toLowerCase() === email.toLowerCase() );
        if( found ) { if( !found.sources.includes( source ) ) found.sources.push( source ); }
        else out.push( { email, sources: [ source ] } );

    };

    add( user.email, "account" );
    for( const identity of user.identities ?? [] ) add( identity.identity_data?.email, oauthProviderOf( identity.provider ) ?? identity.provider );

    return out;

}

/**
 * The notification address to use: the stored one if it is still one of the user's emails,
 * else the main address.
 */
export function effectiveNotificationEmail( stored: string | null | undefined, user: AuthUserLike ): string | null {

    const emails = linkedEmails( user );
    const match = stored ? emails.find( e => e.email.toLowerCase() === stored.toLowerCase() ) : undefined;
    return match?.email ?? user.email ?? emails[ 0 ]?.email ?? null;

}

/** Adds calendar months like Postgres does (Jan 31 + 1 month = Feb 28/29), in UTC. */
export function addMonths( date: Date, months: number ): Date {

    const d = new Date( date.getTime() );
    const day = d.getUTCDate();
    d.setUTCDate( 1 );
    d.setUTCMonth( d.getUTCMonth() + months );
    const lastDay = new Date( Date.UTC( d.getUTCFullYear(), d.getUTCMonth() + 1, 0 ) ).getUTCDate();
    d.setUTCDate( Math.min( day, lastDay ) );
    return d;

}

/** When the next change is allowed after the last one (null = never changed, so allowed now). */
export function nextAllowedAt( kind: CooldownKind, last: string | Date | null | undefined ): Date | null {

    if( !last ) return null;
    const lastDate = typeof last === "string" ? new Date( last ) : last;
    if( Number.isNaN( lastDate.getTime() ) ) return null;

    const rule = ACCOUNT_CONFIG.cooldowns[ kind ];
    if( "months" in rule ) return addMonths( lastDate, rule.months );
    return new Date( lastDate.getTime() + rule.days * 24 * 60 * 60 * 1000 );

}

/** Whether a change is allowed now. */
export function canChangeNow( kind: CooldownKind, last: string | Date | null | undefined, now: Date = new Date() ): boolean {

    const next = nextAllowedAt( kind, last );
    return next === null || now.getTime() >= next.getTime();

}

/** A username suggestion from OAuth metadata (`user_name`, `preferred_username`, `name`), or null. */
export function suggestUsername( metadata: Record<string, unknown> | null | undefined ): string | null {

    for( const key of [ "user_name", "preferred_username", "name", "full_name" ] ) {

        const raw = metadata?.[ key ];
        if( typeof raw !== "string" ) continue;
        const cleaned = raw.replace( /[^A-Za-z0-9_]/g, "" ).slice( 0, ACCOUNT_CONFIG.usernameMax );
        if( USERNAME_PATTERN.test( cleaned ) ) return cleaned;

    }
    return null;

}

export type AccountGate = "login" | "verify" | "welcome" | "ok";

/** Order of the gate: signed in → verified → has a username. */
export function accountGate( user: AuthUserLike | null, username: string | null | undefined ): AccountGate {

    if( !user ) return "login";
    if( !isVerifiedUser( user ) ) return "verify";
    if( !username ) return "welcome";
    return "ok";

}

/**
 * Paths an unverified user may still open (the proxy holds every other one at /verify).
 * Static files (anything with an extension) and Next internals pass too.
 */
const VERIFY_EXEMPT = [ "/login", "/signup", "/forgot-password", "/reset-password", "/verify", "/auth" ];

export function isVerifyExemptPath( pathname: string ): boolean {

    if( pathname === "/" ) return true;
    if( pathname.startsWith( "/_next" ) ) return true;
    if( /\.[A-Za-z0-9]+$/.test( pathname ) ) return true;
    return VERIFY_EXEMPT.some( p => pathname === p || pathname.startsWith( p + "/" ) );

}

/** Only same-site relative paths are followed after a login / confirm link. */
export function safeNextPath( next: string | null | undefined, fallback: string ): string {

    if( !next || !next.startsWith( "/" ) || next.startsWith( "//" ) || next.startsWith( "/\\" ) ) return fallback;
    return next;

}

/** Today's date (YYYY-MM-DD) in Tokyo. */
export function todayInTokyo( now: Date = new Date() ): string {

    return new Intl.DateTimeFormat( "en-CA", { timeZone: ACCOUNT_CONFIG.timezone, year: "numeric", month: "2-digit", day: "2-digit" } ).format( now );

}

/** "2026年12月11日 15:30" in Tokyo time. */
export function formatDateTimeJa( date: Date | string ): string {

    const d = typeof date === "string" ? new Date( date ) : date;
    return new Intl.DateTimeFormat( "ja-JP", { timeZone: ACCOUNT_CONFIG.timezone, year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" } ).format( d );

}

/** Same checks as the `avatars` bucket. Returns a Japanese error or null. */
export function validateAvatarFile( file: { size: number; type: string } ): string | null {

    if( !ACCOUNT_CONFIG.avatarTypes.includes( file.type ) ) return "JPEG・PNG・WebP・GIFの画像を選んでください。";
    if( file.size > ACCOUNT_CONFIG.avatarMaxBytes ) return "画像は2MB以下にしてください。";
    if( file.size === 0 ) return "空のファイルはアップロードできません。";
    return null;

}

/** Storage path of a new avatar: `{user_id}/{random}.{ext}`. */
export function avatarPath( userId: string, type: string, random: string ): string {

    const ext = type === "image/jpeg" ? "jpg" : type.replace( "image/", "" );
    return `${userId}/${random}.${ext}`;

}

/** Why Google / X can't be unlinked right now (Japanese), or null when it can. */
export function unlinkProblem( user: AuthUserLike, provider: OAuthProvider ): string | null {

    const identities = user.identities ?? [];
    const target = identities.find( i => oauthProviderOf( i.provider ) === provider );
    if( !target ) return "連携されていません";

    const rest = identities.filter( i => i !== target );
    if( rest.length === 0 ) return "他にログイン方法がないため解除できません。先にパスワードを設定するか、別のアカウントを連携してください";

    // the account must stay verified (email confirmed, or another Google / X identity)
    if( !user.email_confirmed_at && !rest.some( i => oauthProviderOf( i.provider ) !== null ) ) return "メールアドレスが未確認のため解除できません";

    return null;

}
