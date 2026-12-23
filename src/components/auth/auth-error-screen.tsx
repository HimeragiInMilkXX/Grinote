import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { authErrorReason } from "@/lib/account/auth-ui";
import { buttonVariants } from "../ui/button";
import { AuthPage } from "./auth-shell";
import { cn } from "@/lib/utils";

type Props = {
    /** `?error=` code from /auth/callback or /auth/confirm. */
    code: string | string[] | undefined;
    /** Show 「確認メールを再送する」 (→ /verify). Only when someone is signed in, since a resend needs the session. */
    canResend?: boolean;
};

/**
 * Figma `Page / Auth / CallbackError`. It has no route of its own: the pages that /auth/callback and /auth/confirm
 * redirect to (`/login?error=…`, `/verify?error=…`) show it in place of their form (docs/ui-migration.md Q13).
 */
export default function AuthErrorScreen( { code, canResend }: Props ) {

    const reason = authErrorReason( Array.isArray( code ) ? code[ 0 ] : code );

    return (

        <AuthPage title="認証エラー" description="アカウントの確認または連携を完了できませんでした" titleSize="md" wide>

            <div className="flex items-center justify-end gap-4">
                <CircleAlert aria-hidden className="size-[clamp(1.75rem,2.14vw,2.5625rem)] shrink-0 text-destructive"/>
                <p className="text-[clamp(1.5rem,2.08vw,2.5rem)] font-semibold text-white"> 認証を完了できませんでした </p>
            </div>

            <section className="flex w-full flex-col items-start gap-1.5 text-left">
                <h2 className="text-[clamp(1rem,1.04vw,1.25rem)] font-medium text-white"> {reason.title} </h2>
                { reason.condition && <p className="text-[clamp(0.75rem,0.73vw,0.875rem)] text-[#d8a7c2cc]"> {reason.condition} </p> }
                <p className="pl-6 text-[clamp(0.875rem,0.83vw,1rem)] text-white/90 [word-break:auto-phrase]"> {reason.message} </p>
            </section>

            <div className="flex w-full gap-[clamp(1rem,1.35vw,1.6rem)]">
                <Link href="/login" className={cn( buttonVariants( { variant: "secondary", size: "auth" } ), "flex-1" )}> ログイン画面に戻る </Link>
                { canResend && <Link href="/verify" className={cn( buttonVariants( { size: "auth" } ), "flex-1" )}> 確認メールを再送する </Link> }
            </div>

        </AuthPage>

    );

}
