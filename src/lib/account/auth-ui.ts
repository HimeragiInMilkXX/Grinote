/** Pure helpers of the auth / gate screens (docs/ui-migration.md Slice 1). */

import { describeAccountError } from "./errors";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

/** One failure on the auth error screen (Figma `Row / AuthErrorReason`: title, when it happens, message). */
export type AuthErrorReason = { title: string; condition?: string; message: string };

const DUPLICATE_KEYS = new Set( [ "email_taken", "identity_already_exists", "email_conflict_identity_not_deletable" ] );
const EXPIRED_KEYS = new Set( [ "link", "otp_expired" ] );

/** The reason block for an `?error=` code of /auth/callback or /auth/confirm. Figma copy for the two known cases, the live message otherwise. */
export function authErrorReason( code: string | null | undefined ): AuthErrorReason {

    if( code && DUPLICATE_KEYS.has( code ) ) return {
        title: "メールアドレスの重複",
        condition: "別のGrinoteアカウントで登録済みの場合",
        message: "このGoogle / Xアカウントのメールアドレスは、既に別のアカウントで使われています",
    };

    if( code && EXPIRED_KEYS.has( code ) ) return {
        title: "リンクの有効期限切れ",
        condition: "確認メールの有効期限が過ぎた場合",
        message: "リンクが無効か、有効期限が切れています。ログイン画面または確認画面からリンクを再送してください",
    };

    return {
        title: "エラーの内容",
        message: stripTrailingPeriods( describeAccountError( code, "処理に失敗しました。もう一度お試しください。" ) ),
    };

}

/** UI-only wait between two "resend the confirmation email" clicks (Supabase's own rate limit stays the real guard). */
export const RESEND_COOLDOWN_SECONDS = 60;

/** Whole seconds left until `until` (epoch ms); 0 when there's no wait or it is over. */
export function cooldownRemaining( until: number | null | undefined, now: number ): number {

    if( !until || !Number.isFinite( until ) ) return 0;
    return Math.max( 0, Math.ceil( ( until - now ) / 1000 ) );

}
