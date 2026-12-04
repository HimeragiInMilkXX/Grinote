"use server";

import { redirect } from "next/navigation";
import { createActionClient } from "@/utils/supabase/actions";
import { describeAccountError, type AccountActionResult } from "@/lib/account/errors";
import { isUsernameAvailable } from "@/lib/account/lookup";
import { getRequestOrigin } from "@/lib/account/origin";
import { canChangeNow, formatDateTimeJa, isVerifiedUser, nextAllowedAt } from "@/lib/account/rules";
import { newPasswordSchema, usernameFormSchema, type NewPasswordValues, type UsernameFormValues } from "@/lib/account/schemas";

/**
 * /verify and /account: sends the signup confirmation email again (Supabase rate limits apply).
 * Checks the email itself, not the gate: a user verified through Google / X can still confirm their address.
 */
export async function resendVerification(): Promise<AccountActionResult> {

    const supabase = await createActionClient();
    const { data: { user } } = await supabase.auth.getUser();
    if( !user?.email ) return { ok: false, error: "ログインし直してください。" };
    if( user.email_confirmed_at ) return { ok: true, message: "メールアドレスは確認済みです。" };

    const origin = await getRequestOrigin();
    const { error } = await supabase.auth.resend( { type: "signup", email: user.email, options: { emailRedirectTo: `${origin}/auth/confirm` } } );

    if( error ) {

        console.error( "[auth] resend", error.code, error.message );
        return { ok: false, error: describeAccountError( error, "メールを送信できませんでした。しばらくしてからもう一度お試しください。" ) };

    }

    return { ok: true, message: `${user.email} に確認メールを送信しました。メール内のリンクを開いて登録を完了してください。` };

}

/** /welcome: the first username (free; later changes follow the monthly cooldown). */
export async function setInitialUsername( values: UsernameFormValues ): Promise<AccountActionResult | void> {

    const parsed = usernameFormSchema.safeParse( values );
    if( !parsed.success ) return { ok: false, field: "username", error: parsed.error.issues[ 0 ]?.message ?? "入力内容を確認してください。" };

    const supabase = await createActionClient();
    const { data: { user } } = await supabase.auth.getUser();
    if( !user ) redirect( "/login" );
    if( !isVerifiedUser( user ) ) redirect( "/verify" );

    try {

        if( !await isUsernameAvailable( parsed.data.username, user.id ) ) return { ok: false, field: "username", error: describeAccountError( "username_taken" ) };

    } catch( e ) {

        console.error( "[account] username lookup", e );
        return { ok: false, error: describeAccountError( e ) };

    }

    const { data, error } = await supabase.from( "profile" )
        .update( { username: parsed.data.username } )
        .eq( "user_id", user.id )
        .is( "username", null )
        .select( "user_id" );

    if( error ) return { ok: false, field: "username", error: describeAccountError( error ) };
    // Already had one (another tab): just go on
    if( !data?.length ) console.warn( "[account] welcome: username already set" );

    redirect( "/dashboard" );

}

/** /reset-password: the new password, at most once every 7 days. */
export async function updatePassword( values: NewPasswordValues ): Promise<AccountActionResult | void> {

    const parsed = newPasswordSchema.safeParse( values );
    if( !parsed.success ) return { ok: false, error: "入力内容を確認してください。" };

    const supabase = await createActionClient();
    const { data: { user } } = await supabase.auth.getUser();
    if( !user ) return { ok: false, error: "再設定リンクの有効期限が切れました。もう一度メールを送ってください。" };

    const { data: security } = await supabase.from( "account_security" ).select( "password_changed_at" ).eq( "user_id", user.id ).maybeSingle();
    if( !canChangeNow( "password", security?.password_changed_at ) ) {

        const next = nextAllowedAt( "password", security?.password_changed_at );
        return { ok: false, error: `パスワードは7日に1回まで変更できます。次に変更できるのは ${next ? formatDateTimeJa( next ) : "しばらく後"} です。` };

    }

    const { error } = await supabase.auth.updateUser( { password: parsed.data.password } );
    if( error ) {

        console.error( "[auth] updateUser password", error.code, error.message );
        return { ok: false, error: describeAccountError( error, "パスワードを変更できませんでした。" ) };

    }

    redirect( "/account?password=updated" );

}
