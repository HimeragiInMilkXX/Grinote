/** Japanese text for account errors (DB guard / constraint names and Supabase Auth error codes). */

const MESSAGES: Record<string, string> = {

    // profile_guard / constraints (supabase/migrations/20261204000001_account_system.sql)
    profile_username_locked: "ユーザー名は1か月に1回まで変更できます。",
    profile_username_required: "ユーザー名は空にできません。",
    profile_username_lower_key: "このユーザー名は既に使われています。",
    profile_username_format: "ユーザー名は3〜20文字の半角英数字と「_」で入力してください。",
    profile_notification_email_invalid: "通知先には、連携済みのメールアドレスを選んでください。",
    profile_birthday_invalid: "有効な誕生日を入力してください。",
    profile_gender_check: "性別の入力内容を確認してください。",
    profile_bio_length: "自己紹介は200文字以内で入力してください。",
    profile_avatar_url_check: "プロフィール写真のURLが正しくありません。",
    profile_locked_field: "この項目は変更できません。",

    // Supabase Auth error codes
    email_exists: "このメールアドレスは既に使われています。",
    user_already_exists: "このメールアドレスは既に使われています。",
    identity_already_exists: "このアカウントは既に別のGrinoteアカウントに連携されています。",
    email_conflict_identity_not_deletable: "このメールアドレスは別のアカウントで使われています。",
    over_email_send_rate_limit: "メールの送信回数が上限に達しました。しばらく待ってからもう一度お試しください。",
    over_request_rate_limit: "リクエストが多すぎます。しばらく待ってからもう一度お試しください。",
    same_password: "現在と同じパスワードは使えません。",
    weak_password: "より強いパスワードを設定してください。",
    email_address_invalid: "このメールアドレスは使えません。",
    email_address_not_authorized: "このメールアドレスにはメールを送れません（メール送信の設定を確認してください）。",
    otp_expired: "リンクの有効期限が切れているか、既に使われています。もう一度お試しください。",
    manual_linking_disabled: "アカウント連携が無効になっています（Supabaseの設定が必要です）。",
    provider_disabled: "このログイン方法は現在使えません（Supabaseの設定が必要です）。",
    validation_failed: "入力内容を確認してください。",
    reauthentication_needed: "セキュリティのため、もう一度ログインしてからお試しください。",
    session_not_found: "ログインの有効期限が切れました。もう一度ログインしてください。",
    single_identity_not_deletable: "最後のログイン方法は解除できません。",

    // App-level
    email_taken: "このメールアドレスは既に別のアカウントで使われています。",
    username_taken: "このユーザー名は既に使われています。",
    email_cooldown: "メールアドレスは7日に1回まで変更できます。",
    password_cooldown: "パスワードは7日に1回まで変更できます。",
    email_unverified: "メールアドレスを確認してから変更してください。",
    server_config: "サーバーの設定が不足しています（SUPABASE_SECRET_KEY）。管理者に連絡してください。",
    oauth: "外部アカウントでのログインに失敗しました。もう一度お試しください。",
    link: "リンクが無効か、有効期限が切れています。もう一度お試しください。",

};

/** Known error key in a message / code, if any. */
function keyOf( e: unknown ): string | null {

    if( typeof e === "string" ) return MESSAGES[ e ] ? e : Object.keys( MESSAGES ).find( k => e.includes( k ) ) ?? null;
    if( !e || typeof e !== "object" ) return null;

    const { code, message } = e as { code?: unknown; message?: unknown };
    if( typeof code === "string" && MESSAGES[ code ] ) return code;
    if( code === "23505" ) return "profile_username_lower_key";
    if( typeof message === "string" ) return Object.keys( MESSAGES ).find( k => message.includes( k ) ) ?? null;
    return null;

}

export function describeAccountError( e: unknown, fallback = "処理に失敗しました。もう一度お試しください。" ): string {

    const key = keyOf( e );
    return key ? MESSAGES[ key ] : fallback;

}

/** Result of the account server actions (they redirect on success when there's a next page). */
export type AccountActionResult =
    | { ok: true; message?: string }
    | { ok: false; error: string; field?: string };
