import { describe, expect, it } from "vitest";
import { authErrorReason, cooldownRemaining, RESEND_COOLDOWN_SECONDS } from "./auth-ui";

describe( "authErrorReason", () => {

    it( "uses the duplicate-email block for taken emails", () => {

        for( const code of [ "email_taken", "identity_already_exists" ] ) expect( authErrorReason( code ).title ).toBe( "メールアドレスの重複" );

    } );

    it( "uses the expired-link block for bad or old links", () => {

        for( const code of [ "link", "otp_expired" ] ) {

            const reason = authErrorReason( code );
            expect( reason.title ).toBe( "リンクの有効期限切れ" );
            expect( reason.condition ).toBeTruthy();

        }

    } );

    it( "falls back to the live message without a trailing period", () => {

        expect( authErrorReason( "oauth" ).message ).toBe( "外部アカウントでのログインに失敗しました。もう一度お試しください" );
        expect( authErrorReason( "something_unknown" ).message ).toBe( "処理に失敗しました。もう一度お試しください" );
        expect( authErrorReason( undefined ).title ).toBe( "エラーの内容" );

    } );

} );

describe( "cooldownRemaining", () => {

    it( "counts whole seconds up and never goes below 0", () => {

        const now = 1_000_000;
        expect( cooldownRemaining( now + RESEND_COOLDOWN_SECONDS * 1000, now ) ).toBe( 60 );
        expect( cooldownRemaining( now + 45_100, now ) ).toBe( 46 );
        expect( cooldownRemaining( now - 1, now ) ).toBe( 0 );
        expect( cooldownRemaining( null, now ) ).toBe( 0 );
        expect( cooldownRemaining( Number.NaN, now ) ).toBe( 0 );

    } );

} );
