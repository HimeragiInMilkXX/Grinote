"use server";

import { revalidatePath } from "next/cache";
import { createActionClient } from "@/utils/supabase/actions";
import { requireUser } from "@/utils/supabase/server";
import { AVATAR_BUCKET, OAUTH_PROVIDERS, PROVIDER_LABELS, type OAuthProvider } from "@/lib/account/config";
import { describeAccountError, type AccountActionResult } from "@/lib/account/errors";
import { isEmailInUse, isUsernameAvailable } from "@/lib/account/lookup";
import { getRequestOrigin } from "@/lib/account/origin";
import { canChangeNow, formatDateTimeJa, isVerifiedUser, linkedEmails, nextAllowedAt, oauthProviderOf, todayInTokyo, unlinkProblem, type CooldownKind } from "@/lib/account/rules";
import {
    emailFormSchema, notificationSchema, profileDetailsSchema, toProfileDetailsPatch, usernameFormSchema,
    type EmailFormValues, type NotificationValues, type ProfileDetailsValues, type UsernameFormValues,
} from "@/lib/account/schemas";

const COOLDOWN_TEXT: Record<CooldownKind, string> = {
    username: "ユーザー名は1か月に1回まで変更できます。",
    email: "メールアドレスは7日に1回まで変更できます。",
    password: "パスワードは7日に1回まで変更できます。",
};

function cooldownError( kind: CooldownKind, last: string | null | undefined ): AccountActionResult | null {

    if( canChangeNow( kind, last ) ) return null;
    const next = nextAllowedAt( kind, last );
    return { ok: false, error: `${COOLDOWN_TEXT[ kind ]}次に変更できるのは ${next ? formatDateTimeJa( next ) : "しばらく後"} です。` };

}

/** Refresh /account and every layout that shows the menu (photo / username). */
function refresh() {

    revalidatePath( "/", "layout" );

}

async function session() {

    const supabase = await createActionClient();
    const user = await requireUser( supabase );
    return { supabase, user };

}

export async function updateUsername( values: UsernameFormValues ): Promise<AccountActionResult> {

    const parsed = usernameFormSchema.safeParse( values );
    if( !parsed.success ) return { ok: false, field: "username", error: parsed.error.issues[ 0 ]?.message ?? "入力内容を確認してください。" };

    const { supabase, user } = await session();
    const { data: profile } = await supabase.from( "profile" ).select( "username, username_changed_at" ).eq( "user_id", user.id ).single();

    if( profile?.username === parsed.data.username ) return { ok: true, message: "変更はありません。" };
    const locked = profile?.username ? cooldownError( "username", profile.username_changed_at ) : null;
    if( locked ) return locked;

    try {

        if( !await isUsernameAvailable( parsed.data.username, user.id ) ) return { ok: false, field: "username", error: describeAccountError( "username_taken" ) };

    } catch( e ) {

        console.error( "[account] username lookup", e );
        return { ok: false, error: describeAccountError( e ) };

    }

    const { error } = await supabase.from( "profile" ).update( { username: parsed.data.username } ).eq( "user_id", user.id );
    if( error ) return { ok: false, field: "username", error: describeAccountError( error ) };

    refresh();
    return { ok: true, message: "ユーザー名を変更しました。次の変更は1か月後からできます。" };

}

export async function requestEmailChange( values: EmailFormValues ): Promise<AccountActionResult> {

    const parsed = emailFormSchema.safeParse( values );
    if( !parsed.success ) return { ok: false, field: "email", error: parsed.error.issues[ 0 ]?.message ?? "入力内容を確認してください。" };
    const email = parsed.data.email;

    const { supabase, user } = await session();
    if( !user.email_confirmed_at ) return { ok: false, error: describeAccountError( "email_unverified" ) };
    if( user.email?.toLowerCase() === email.toLowerCase() ) return { ok: false, field: "email", error: "現在のメールアドレスと同じです。" };

    const { data: security } = await supabase.from( "account_security" ).select( "email_changed_at" ).eq( "user_id", user.id ).maybeSingle();
    const locked = cooldownError( "email", security?.email_changed_at );
    if( locked ) return locked;

    try {

        if( await isEmailInUse( email, user.id ) ) return { ok: false, field: "email", error: describeAccountError( "email_taken" ) };

    } catch( e ) {

        console.error( "[account] email lookup", e );
        return { ok: false, error: describeAccountError( e ) };

    }

    const origin = await getRequestOrigin();
    const { error } = await supabase.auth.updateUser( { email }, { emailRedirectTo: `${origin}/auth/confirm?next=${ encodeURIComponent( "/account?email=updated" ) }` } );

    if( error ) {

        console.error( "[account] updateUser email", error.code, error.message );
        return { ok: false, field: "email", error: describeAccountError( error, "メールアドレスを変更できませんでした。" ) };

    }

    refresh();
    return { ok: true, message: `確認メールを送信しました。現在のアドレスと ${email} の両方に届くリンクを開くと、変更が完了します。` };

}

export async function updateNotifications( values: NotificationValues ): Promise<AccountActionResult> {

    const parsed = notificationSchema.safeParse( values );
    if( !parsed.success ) return { ok: false, error: "入力内容を確認してください。" };

    const { supabase, user } = await session();

    let email = parsed.data.email;
    if( email ) {

        const match = linkedEmails( user ).find( e => e.email.toLowerCase() === email!.toLowerCase() );
        if( !match ) return { ok: false, error: describeAccountError( "profile_notification_email_invalid" ) };
        email = match.email;

    }

    const { error } = await supabase.from( "profile" )
        .update( { email_notifications: parsed.data.enabled, ...( email ? { notification_email: email } : {} ) } )
        .eq( "user_id", user.id );
    if( error ) return { ok: false, error: describeAccountError( error ) };

    refresh();
    return { ok: true, message: "通知の設定を保存しました。" };

}

export async function updateProfileDetails( values: ProfileDetailsValues ): Promise<AccountActionResult> {

    const parsed = profileDetailsSchema( todayInTokyo() ).safeParse( values );
    if( !parsed.success ) return { ok: false, error: parsed.error.issues[ 0 ]?.message ?? "入力内容を確認してください。" };

    const { supabase, user } = await session();
    const { error } = await supabase.from( "profile" ).update( toProfileDetailsPatch( parsed.data ) ).eq( "user_id", user.id );
    if( error ) return { ok: false, error: describeAccountError( error ) };

    refresh();
    return { ok: true, message: "プロフィールを保存しました。" };

}

/** After the browser uploaded `avatars/{user_id}/…`: point the profile at it and remove the previous file. */
export async function setAvatar( path: string ): Promise<AccountActionResult> {

    const { supabase, user } = await session();
    if( !path.startsWith( `${user.id}/` ) || path.includes( ".." ) ) return { ok: false, error: "画像の保存先が正しくありません。" };

    const { data: profile } = await supabase.from( "profile" ).select( "avatar_path" ).eq( "user_id", user.id ).single();
    const { data: { publicUrl } } = supabase.storage.from( AVATAR_BUCKET ).getPublicUrl( path );

    const { error } = await supabase.from( "profile" ).update( { avatar_url: publicUrl, avatar_path: path } ).eq( "user_id", user.id );
    if( error ) {

        await supabase.storage.from( AVATAR_BUCKET ).remove( [ path ] );
        return { ok: false, error: describeAccountError( error ) };

    }

    if( profile?.avatar_path && profile.avatar_path !== path ) {

        const { error: removeError } = await supabase.storage.from( AVATAR_BUCKET ).remove( [ profile.avatar_path ] );
        if( removeError ) console.warn( "[account] remove old avatar", removeError.message );

    }

    refresh();
    return { ok: true, message: "プロフィール写真を変更しました。" };

}

export async function removeAvatar(): Promise<AccountActionResult> {

    const { supabase, user } = await session();
    const { data: profile } = await supabase.from( "profile" ).select( "avatar_path" ).eq( "user_id", user.id ).single();

    const { error } = await supabase.from( "profile" ).update( { avatar_url: null, avatar_path: null } ).eq( "user_id", user.id );
    if( error ) return { ok: false, error: describeAccountError( error ) };

    if( profile?.avatar_path ) await supabase.storage.from( AVATAR_BUCKET ).remove( [ profile.avatar_path ] );

    refresh();
    return { ok: true, message: "プロフィール写真を削除しました。" };

}

/** Sends the reset email to the signed-in user's address (also sets a first password for Google / X accounts). */
export async function sendPasswordChangeEmail(): Promise<AccountActionResult> {

    const { supabase, user } = await session();
    if( !user.email ) return { ok: false, error: "メールアドレスが登録されていません。" };
    if( !isVerifiedUser( user ) ) return { ok: false, error: describeAccountError( "email_unverified" ) };

    const { data: security } = await supabase.from( "account_security" ).select( "password_changed_at" ).eq( "user_id", user.id ).maybeSingle();
    const locked = cooldownError( "password", security?.password_changed_at );
    if( locked ) return locked;

    const origin = await getRequestOrigin();
    const { error } = await supabase.auth.resetPasswordForEmail( user.email, { redirectTo: `${origin}/auth/confirm?next=/reset-password` } );
    if( error ) {

        console.error( "[account] resetPasswordForEmail", error.code, error.message );
        return { ok: false, error: describeAccountError( error, "メールを送信できませんでした。" ) };

    }

    return { ok: true, message: `${user.email} にパスワード変更用のメールを送信しました。` };

}

/** Sends the confirmation mail of a pending email change again (no new change, so no weekly limit). */
export async function resendEmailChange(): Promise<AccountActionResult> {

    const { supabase, user } = await session();
    if( !user.new_email ) return { ok: false, error: "確認待ちのメールアドレスがありません。" };

    const origin = await getRequestOrigin();
    const { error } = await supabase.auth.resend( {
        type: "email_change",
        email: user.new_email,
        options: { emailRedirectTo: `${origin}/auth/confirm?next=${ encodeURIComponent( "/account?email=updated" ) }` },
    } );

    if( error ) {

        console.error( "[account] resend email_change", error.code, error.message );
        return { ok: false, error: describeAccountError( error, "確認メールを再送できませんでした。" ) };

    }

    return { ok: true, message: `${user.new_email} に確認メールを再送しました。` };

}

/** 連携解除: removes the Google / X identity unless it is the last way to sign in (`unlinkProblem`). */
export async function unlinkProvider( provider: OAuthProvider ): Promise<AccountActionResult> {

    if( !( OAUTH_PROVIDERS as readonly string[] ).includes( provider ) ) return { ok: false, error: "連携を解除できませんでした。" };

    const { supabase, user } = await session();

    const problem = unlinkProblem( user, provider );
    if( problem ) return { ok: false, error: problem };

    const identity = ( user.identities ?? [] ).find( i => oauthProviderOf( i.provider ) === provider );
    if( !identity ) return { ok: false, error: "連携されていません。" };

    const { error } = await supabase.auth.unlinkIdentity( identity );
    if( error ) {

        console.error( "[account] unlinkIdentity", error.code, error.message );
        return { ok: false, error: describeAccountError( error, `${PROVIDER_LABELS[ provider ]}の連携を解除できませんでした。` ) };

    }

    // the notification address may have been the unlinked identity's: fall back to the main address
    const unlinkedEmail = identity.identity_data?.email;
    if( typeof unlinkedEmail === "string" && user.email ) {

        const stillLinked = linkedEmails( { ...user, identities: ( user.identities ?? [] ).filter( i => i !== identity ) } ).some( e => e.email.toLowerCase() === unlinkedEmail.toLowerCase() );
        if( !stillLinked ) {

            const { error: notifyError } = await supabase.from( "profile" ).update( { notification_email: user.email } ).eq( "user_id", user.id ).ilike( "notification_email", unlinkedEmail );
            if( notifyError ) console.warn( "[account] notification email after unlink", notifyError.message );

        }

    }

    refresh();
    return { ok: true, message: `${PROVIDER_LABELS[ provider ]}の連携を解除しました。` };

}
