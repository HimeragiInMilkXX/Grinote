"use client";

import { useState, useTransition } from "react";
import { MailCheck } from "lucide-react";
import { resendVerification } from "@/app/(gate)/actions";
import { logout } from "@/app/(auth)/actions";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import OAuthButtons from "./oauth-buttons";
import { AuthCard, AuthErrorNotice, AuthInfoNotice, OrDivider } from "./auth-card";

/** /verify: resend the confirmation email, or prove the account with Google / X. */
export default function VerifyPanel( { email, error }: { email: string; error?: string | string[] } ) {

    const [ pending, startTransition ] = useTransition();
    const [ result, setResult ] = useState<{ ok: boolean; text: string } | null>( null );

    function resend() {

        startTransition( async () => {

            const r = await resendVerification();
            setResult( r.ok ? { ok: true, text: r.message ?? "送信しました。" } : { ok: false, text: r.error } );

        } );

    }

    return (

        <AuthCard
            title="メールアドレスの確認"
            description="Grinoteを使い始める前に、アカウントの確認が必要です"
            footer={
                <Button variant="ghost" size="sm" onClick={() => startTransition( async () => { await logout(); } )} disabled={pending}>
                    別のアカウントでログイン（ログアウト）
                </Button>
            }
        >

            <AuthErrorNotice code={error}/>

            <div className="flex items-start gap-3 rounded-xl bg-muted/60 p-4 text-sm">
                <MailCheck className="mt-0.5 size-5 shrink-0 text-muted-foreground"/>
                <p>
                    <span className="font-medium break-all">{email}</span> に届く確認メールのリンクを開くと、登録が完了します。
                    メールが見つからない場合は、迷惑メールフォルダも確認してください。
                </p>
            </div>

            { result && ( result.ok ? <AuthInfoNotice> {result.text} </AuthInfoNotice> : <AuthErrorNotice message={result.text}/> ) }

            <Button onClick={resend} disabled={pending} className="w-full">
                { pending && <Spinner/> }
                確認メールを再送する
            </Button>

            <OrDivider/>
            <p className="text-xs text-muted-foreground"> Google または X のアカウントを連携しても、確認を完了できます。 </p>
            <OAuthButtons mode="link" next="/dashboard" from="/verify" label={ p => `${p}を連携して確認` }/>

        </AuthCard>

    );

}
