import { describe, expect, it } from "vitest";
import {
    accountGate, addMonths, avatarPath, canChangeNow, effectiveNotificationEmail, hasPasswordIdentity,
    isEmailIdentifier, isVerifiedUser, isVerifyExemptPath, linkedEmails, linkedOAuthProviders, nextAllowedAt,
    safeNextPath, suggestUsername, todayInTokyo, unlinkProblem, USERNAME_PATTERN, validateAvatarFile,
} from "./rules";
import { profileDetailsSchema, signupSchema, toProfileDetailsPatch, fromProfileDetails } from "./schemas";
import { describeAccountError } from "./errors";

const emailUser = ( confirmed: boolean ) => ( {
    email: "a@example.com",
    email_confirmed_at: confirmed ? "2026-12-01T00:00:00Z" : null,
    identities: [ { provider: "email", identity_data: { email: "a@example.com" } } ],
} );

describe( "username", () => {

    it( "accepts 3–20 letters, digits and _ only", () => {

        expect( USERNAME_PATTERN.test( "abc" ) ).toBe( true );
        expect( USERNAME_PATTERN.test( "A_b_1234567890123456" ) ).toBe( true );
        expect( USERNAME_PATTERN.test( "ab" ) ).toBe( false );
        expect( USERNAME_PATTERN.test( "a".repeat( 21 ) ) ).toBe( false );
        expect( USERNAME_PATTERN.test( "a@b" ) ).toBe( false );
        expect( USERNAME_PATTERN.test( "日本語ユーザー" ) ).toBe( false );

    } );

    it( "tells an email from a username by @", () => {

        expect( isEmailIdentifier( "me@example.com" ) ).toBe( true );
        expect( isEmailIdentifier( "me_123" ) ).toBe( false );

    } );

    it( "suggests a clean username from OAuth metadata", () => {

        expect( suggestUsername( { user_name: "oscar.dev" } ) ).toBe( "oscardev" );
        expect( suggestUsername( { name: "あ", full_name: "Oscar Ang" } ) ).toBe( "OscarAng" );
        expect( suggestUsername( { name: "あい" } ) ).toBeNull();
        expect( suggestUsername( null ) ).toBeNull();

    } );

} );

describe( "verification", () => {

    it( "needs a confirmed email or a Google / X identity", () => {

        expect( isVerifiedUser( emailUser( true ) ) ).toBe( true );
        expect( isVerifiedUser( emailUser( false ) ) ).toBe( false );
        expect( isVerifiedUser( { ...emailUser( false ), identities: [ ...emailUser( false ).identities, { provider: "google" } ] } ) ).toBe( true );
        expect( isVerifiedUser( { email_confirmed_at: null, identities: [ { provider: "twitter" } ] } ) ).toBe( true );
        expect( isVerifiedUser( { email_confirmed_at: null, identities: [], app_metadata: { providers: [ "x" ] } } ) ).toBe( true );

    } );

    it( "lists linked OAuth providers and the password identity", () => {

        const u = { identities: [ { provider: "email" }, { provider: "twitter" } ] };
        expect( linkedOAuthProviders( u ) ).toEqual( [ "x" ] );
        expect( hasPasswordIdentity( u ) ).toBe( true );
        expect( hasPasswordIdentity( { identities: [ { provider: "google" } ] } ) ).toBe( false );

    } );

    it( "orders the gate: login → verify → welcome → ok", () => {

        expect( accountGate( null, null ) ).toBe( "login" );
        expect( accountGate( emailUser( false ), "me" ) ).toBe( "verify" );
        expect( accountGate( emailUser( true ), null ) ).toBe( "welcome" );
        expect( accountGate( emailUser( true ), "me" ) ).toBe( "ok" );

    } );

    it( "lets unverified users reach only the auth pages and static files", () => {

        for( const p of [ "/", "/login", "/signup", "/verify", "/auth/confirm", "/auth/callback", "/forgot-password", "/reset-password", "/_next/static/x.js", "/items/food/apple.png", "/character/rive/a/stage1.riv" ] )
            expect( isVerifyExemptPath( p ), p ).toBe( true );
        for( const p of [ "/dashboard", "/welcome", "/account", "/api/chat", "/project/1/tree", "/calendar", "/verifyx", "/loginx" ] )
            expect( isVerifyExemptPath( p ), p ).toBe( false );

    } );

} );

describe( "emails", () => {

    it( "dedupes the main address and identity emails case-insensitively", () => {

        const user = {
            email: "Me@Example.com",
            identities: [
                { provider: "email", identity_data: { email: "me@example.com" } },
                { provider: "google", identity_data: { email: "me@gmail.com" } },
                { provider: "x", identity_data: {} },
            ],
        };
        expect( linkedEmails( user ) ).toEqual( [
            { email: "Me@Example.com", sources: [ "account", "email" ] },
            { email: "me@gmail.com", sources: [ "google" ] },
        ] );

    } );

    it( "falls back to the main address when the stored notification email is gone", () => {

        const user = { email: "a@example.com", identities: [ { provider: "google", identity_data: { email: "g@gmail.com" } } ] };
        expect( effectiveNotificationEmail( "G@gmail.com", user ) ).toBe( "g@gmail.com" );
        expect( effectiveNotificationEmail( "old@example.com", user ) ).toBe( "a@example.com" );
        expect( effectiveNotificationEmail( null, user ) ).toBe( "a@example.com" );

    } );

} );

describe( "cooldowns", () => {

    it( "adds calendar months like Postgres", () => {

        expect( addMonths( new Date( "2026-01-31T10:00:00Z" ), 1 ).toISOString() ).toBe( "2026-02-28T10:00:00.000Z" );
        expect( addMonths( new Date( "2028-01-31T10:00:00Z" ), 1 ).toISOString() ).toBe( "2028-02-29T10:00:00.000Z" );
        expect( addMonths( new Date( "2026-12-15T00:00:00Z" ), 1 ).toISOString() ).toBe( "2027-01-15T00:00:00.000Z" );

    } );

    it( "allows a first change, then waits a month (username) or 7 days (email, password)", () => {

        const last = "2026-12-01T00:00:00Z";
        expect( nextAllowedAt( "username", null ) ).toBeNull();
        expect( canChangeNow( "username", null ) ).toBe( true );
        expect( nextAllowedAt( "username", last )!.toISOString() ).toBe( "2027-01-01T00:00:00.000Z" );
        expect( nextAllowedAt( "email", last )!.toISOString() ).toBe( "2026-12-08T00:00:00.000Z" );
        expect( canChangeNow( "password", last, new Date( "2026-12-07T23:59:59Z" ) ) ).toBe( false );
        expect( canChangeNow( "password", last, new Date( "2026-12-08T00:00:00Z" ) ) ).toBe( true );

    } );

} );

describe( "schemas", () => {

    const valid = { username: "oscar_1", email: "a@example.com", password: "Abcdef1!", confirmPassword: "Abcdef1!" };

    it( "signup needs matching passwords and a valid username", () => {

        expect( signupSchema.safeParse( valid ).success ).toBe( true );
        const mismatch = signupSchema.safeParse( { ...valid, confirmPassword: "Abcdef1?" } );
        expect( mismatch.success ).toBe( false );
        expect( mismatch.error?.issues[ 0 ].path ).toEqual( [ "confirmPassword" ] );
        expect( signupSchema.safeParse( { ...valid, username: "a b" } ).success ).toBe( false );
        expect( signupSchema.safeParse( { ...valid, password: "abcdefgh", confirmPassword: "abcdefgh" } ).success ).toBe( false );

    } );

    it( "profile details: custom gender text, bio ≤ 200, birthday not in the future", () => {

        const schema = profileDetailsSchema( "2026-12-04" );
        const base = { gender: "none" as const, genderCustom: "", selfIdentity: "", bio: "", birthday: "" };
        expect( schema.safeParse( base ).success ).toBe( true );
        expect( schema.safeParse( { ...base, gender: "custom" } ).success ).toBe( false );
        expect( schema.safeParse( { ...base, gender: "custom", genderCustom: "ノンバイナリー" } ).success ).toBe( true );
        expect( schema.safeParse( { ...base, selfIdentity: "香港人" } ).success ).toBe( true );
        expect( schema.safeParse( { ...base, selfIdentity: "あ".repeat( 30 ) } ).success ).toBe( true );
        expect( schema.safeParse( { ...base, selfIdentity: "あ".repeat( 31 ) } ).success ).toBe( false );
        expect( schema.safeParse( { ...base, bio: "あ".repeat( 201 ) } ).success ).toBe( false );
        expect( schema.safeParse( { ...base, birthday: "2026-12-05" } ).success ).toBe( false );
        expect( schema.safeParse( { ...base, birthday: "1899-12-31" } ).success ).toBe( false );
        expect( schema.safeParse( { ...base, birthday: "2004-02-29" } ).success ).toBe( true );

    } );

    it( "maps form values to columns and back", () => {

        const patch = toProfileDetailsPatch( { gender: "male", genderCustom: "ignored", selfIdentity: "  香港人 ", bio: "  hi  ", birthday: "" } );
        expect( patch ).toEqual( { gender: "male", gender_custom: null, self_identity: "香港人", bio: "hi", birthday: null } );
        expect( toProfileDetailsPatch( { gender: "none", genderCustom: "", selfIdentity: "   ", bio: "", birthday: "" } ).self_identity ).toBeNull();
        expect( fromProfileDetails( { gender: null, gender_custom: null, self_identity: "香港人", bio: null, birthday: "2000-01-01" } ) )
            .toEqual( { gender: "none", genderCustom: "", selfIdentity: "香港人", bio: "", birthday: "2000-01-01" } );

    } );

} );

describe( "misc", () => {

    it( "follows only same-site next paths", () => {

        expect( safeNextPath( "/account", "/dashboard" ) ).toBe( "/account" );
        expect( safeNextPath( "//evil.com", "/dashboard" ) ).toBe( "/dashboard" );
        expect( safeNextPath( "https://evil.com", "/dashboard" ) ).toBe( "/dashboard" );
        expect( safeNextPath( "/\\evil.com", "/dashboard" ) ).toBe( "/dashboard" );
        expect( safeNextPath( null, "/dashboard" ) ).toBe( "/dashboard" );

    } );

    it( "uses the Tokyo day", () => {

        expect( todayInTokyo( new Date( "2026-12-04T15:30:00Z" ) ) ).toBe( "2026-12-05" );

    } );

    it( "checks avatars like the bucket", () => {

        expect( validateAvatarFile( { size: 1000, type: "image/png" } ) ).toBeNull();
        expect( validateAvatarFile( { size: 3 * 1024 * 1024, type: "image/png" } ) ).not.toBeNull();
        expect( validateAvatarFile( { size: 1000, type: "image/svg+xml" } ) ).not.toBeNull();
        expect( avatarPath( "u1", "image/jpeg", "r" ) ).toBe( "u1/r.jpg" );

    } );

    it( "maps DB and auth errors to Japanese", () => {

        expect( describeAccountError( { message: "profile_username_locked" } ) ).toContain( "1か月" );
        expect( describeAccountError( { code: "23505", message: "duplicate key value violates unique constraint" } ) ).toContain( "既に使われています" );
        expect( describeAccountError( { code: "over_email_send_rate_limit", message: "x" } ) ).toContain( "上限" );
        expect( describeAccountError( { message: "???" }, "fallback" ) ).toBe( "fallback" );

    } );

} );

describe( "unlinkProblem", () => {

    const google = { provider: "google", identity_data: { email: "g@example.com" } };
    const x = { provider: "twitter", identity_data: { email: "x@example.com" } };
    const email = { provider: "email", identity_data: { email: "a@example.com" } };

    it( "allows it while another login method stays", () => {

        expect( unlinkProblem( { email_confirmed_at: "2026-12-01", identities: [ email, google ] }, "google" ) ).toBeNull();
        expect( unlinkProblem( { email_confirmed_at: "2026-12-01", identities: [ google, x ] }, "x" ) ).toBeNull();

    } );

    it( "refuses the last login method and a provider that isn't linked", () => {

        expect( unlinkProblem( { email_confirmed_at: "2026-12-01", identities: [ google ] }, "google" ) ).toContain( "他にログイン方法がない" );
        expect( unlinkProblem( { email_confirmed_at: "2026-12-01", identities: [ email ] }, "google" ) ).toBe( "連携されていません" );

    } );

    it( "refuses when the account would become unverified", () => {

        expect( unlinkProblem( { email_confirmed_at: null, identities: [ email, google ] }, "google" ) ).toContain( "未確認" );
        expect( unlinkProblem( { email_confirmed_at: null, identities: [ google, x ] }, "google" ) ).toBeNull();

    } );

} );
