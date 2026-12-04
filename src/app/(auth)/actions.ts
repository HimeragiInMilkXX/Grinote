"use server";

import { redirect } from "next/navigation";
import { createActionClient } from "@/utils/supabase/actions";
import { describeAccountError, type AccountActionResult } from "@/lib/account/errors";
import { findLoginEmail, isEmailInUse, isUsernameAvailable } from "@/lib/account/lookup";
import { getRequestOrigin } from "@/lib/account/origin";
import { isEmailIdentifier } from "@/lib/account/rules";
import {
    forgotPasswordSchema, loginSchema, signupSchema,
    type ForgotPasswordValues, type LoginValues, type SignupValues,
} from "@/lib/account/schemas";

const INVALID_LOGIN = "ユーザー名（メールアドレス）またはパスワードが正しくありません。";

/** Email for a login identifier: an email as is, a username through the server-only lookup. */
async function resolveEmail( identifier: string ): Promise<string | null> {

    return isEmailIdentifier( identifier ) ? identifier : findLoginEmail( identifier );

}

export async function login( values: LoginValues ): Promise<AccountActionResult | void> {

    const parsed = loginSchema.safeParse( values );
    if( !parsed.success ) return { ok: false, error: "入力内容を確認してください。" };

    let email: string | null;
    try {

        email = await resolveEmail( parsed.data.identifier );

    } catch( e ) {

        console.error( "[auth] login lookup", e );
        return { ok: false, error: describeAccountError( e ) };

    }
    if( !email ) return { ok: false, error: INVALID_LOGIN };

    const supabase = await createActionClient();
    const { error } = await supabase.auth.signInWithPassword( { email, password: parsed.data.password } );

    if( error ) {

        if( error.code === "over_request_rate_limit" ) return { ok: false, error: describeAccountError( error ) };
        // Only when unverified sign-ins are off in Supabase (see docs/account-system.md)
        if( error.code === "email_not_confirmed" ) return { ok: false, error: "メールアドレスが確認されていません。確認メールのリンクを開いてから、もう一度ログインしてください。" };
        return { ok: false, error: INVALID_LOGIN };

    }

    redirect( "/dashboard" );

}

export async function signup( values: SignupValues ): Promise<AccountActionResult | void> {

    const parsed = signupSchema.safeParse( values );
    if( !parsed.success ) return { ok: false, error: "入力内容を確認してください。" };
    const { username, email, password } = parsed.data;

    try {

        if( !await isUsernameAvailable( username ) ) return { ok: false, field: "username", error: describeAccountError( "username_taken" ) };
        if( await isEmailInUse( email ) ) return { ok: false, field: "email", error: describeAccountError( "email_taken" ) };

    } catch( e ) {

        console.error( "[auth] signup lookup", e );
        return { ok: false, error: describeAccountError( e ) };

    }

    const supabase = await createActionClient();
    const origin = await getRequestOrigin();

    const { data, error } = await supabase.auth.signUp( {
        email,
        password,
        options: { data: { username }, emailRedirectTo: `${origin}/auth/confirm` },
    } );

    if( error ) {

        console.error( "[auth] signUp", error.code, error.message );
        return { ok: false, error: describeAccountError( error, "アカウントを作成できませんでした。もう一度お試しください。" ) };

    }

    // Supabase hides an existing address behind a user without identities
    if( data.user && ( data.user.identities ?? [] ).length === 0 ) return { ok: false, field: "email", error: describeAccountError( "email_taken" ) };

    if( !data.session ) {

        // Unverified sign-in is allowed (mailer_allow_unverified_email_sign_ins), so this normally succeeds
        const { error: signInError } = await supabase.auth.signInWithPassword( { email, password } );
        if( signInError ) return { ok: true, message: "確認メールを送信しました。メール内のリンクから登録を完了してから、ログインしてください。" };

    }

    redirect( "/verify" );

}

/** Always answers the same way, so it can't be used to find out which accounts exist. */
export async function requestPasswordReset( values: ForgotPasswordValues ): Promise<AccountActionResult> {

    const parsed = forgotPasswordSchema.safeParse( values );
    if( !parsed.success ) return { ok: false, error: "入力内容を確認してください。" };

    const sent: AccountActionResult = {
        ok: true,
        message: "アカウントが見つかった場合、パスワード再設定用のメールを送信しました。メールが届かない場合は、迷惑メールフォルダも確認してください。",
    };

    let email: string | null;
    try {

        email = await resolveEmail( parsed.data.identifier );

    } catch( e ) {

        console.error( "[auth] reset lookup", e );
        return { ok: false, error: describeAccountError( e ) };

    }
    if( !email ) return sent;

    const supabase = await createActionClient();
    const origin = await getRequestOrigin();
    const { error } = await supabase.auth.resetPasswordForEmail( email, { redirectTo: `${origin}/auth/confirm?next=/reset-password` } );

    if( error ) {

        console.error( "[auth] resetPasswordForEmail", error.code, error.message );
        if( error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit" ) return { ok: false, error: describeAccountError( error ) };

    }

    return sent;

}

export async function logout() {

    const supabase = await createActionClient();

    await supabase.auth.signOut();

    redirect( "/login" );

}
