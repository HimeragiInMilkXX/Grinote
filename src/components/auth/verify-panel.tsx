"use client";

import { useEffect, useState, useTransition } from "react";
import { resendVerification } from "@/app/(gate)/actions";
import { logout } from "@/app/(auth)/actions";
import { cooldownRemaining, RESEND_COOLDOWN_SECONDS } from "@/lib/account/auth-ui";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import OAuthButtons from "./oauth-buttons";
import AuthErrorScreen from "./auth-error-screen";
import { AuthNotice, AuthPage } from "./auth-shell";

const COOLDOWN_KEY = "grinote:verify-resend-until";

/**
 * UI-only wait after a resend (Figma `State / VerifyGateCooldownAndAlerts`). The end time is kept in localStorage so a
 * reload doesn't skip it; Supabase's own rate limit still decides what the server accepts.
 */
function useResendCooldown() {

    const [ until, setUntil ] = useState<number | null>( null );
    const [ now, setNow ] = useState( () => Date.now() );
    const remaining = cooldownRemaining( until, now );

    useEffect( () => {

        const saved = Number( window.localStorage.getItem( COOLDOWN_KEY ) );
        if( saved ) { setUntil( saved ); setNow( Date.now() ); }

    }, [] );

    useEffect( () => {

        if( remaining <= 0 ) return;
        const id = window.setInterval( () => setNow( Date.now() ), 1000 );
        return () => window.clearInterval( id );

    }, [ remaining ] );

    function start() {

        const end = Date.now() + RESEND_COOLDOWN_SECONDS * 1000;
        window.localStorage.setItem( COOLDOWN_KEY, String( end ) );
        setUntil( end );
        setNow( Date.now() );

    }

    return { remaining, start };

}

/** /verify: resend the confirmation email, or prove the account with Google / X. */
export default function VerifyPanel( { email, error }: { email: string; error?: string | string[] } ) {

    const [ pending, startTransition ] = useTransition();
    const [ result, setResult ] = useState<{ ok: boolean; text: string } | null>( null );
    const cooldown = useResendCooldown();

    function resend() {

        startTransition( async () => {

            const r = await resendVerification();
            setResult( r.ok ? { ok: true, text: r.message ?? "送信しました。" } : { ok: false, text: r.error } );
            if( r.ok ) cooldown.start();

        } );

    }

    // /auth/callback and /auth/confirm send their failures here (?error=…); a resend needs this signed-in session
    if( error ) return <AuthErrorScreen code={error} canResend/>;

    return (

        <AuthPage
            title="メールアドレスの確認"
            description="Grinoteを使い始める前に、アカウントの確認が必要です"
            titleSize="md"
            footer={
                <>
                    <OAuthButtons variant="tile" caption="Google・Xを連携して確認" mode="link" next="/dashboard" from="/verify" label={ p => `${p}を連携して確認` }/>
                    <button
                        type="button"
                        onClick={() => startTransition( async () => { await logout(); } )}
                        disabled={pending}
                        className="cursor-pointer text-[clamp(0.75rem,0.68vw,0.8125rem)] font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                    >
                        別のアカウントでログイン（ログアウト）
                    </button>
                </>
            }
        >

            <div className="flex w-full flex-col items-end gap-2.5">
                <p className="text-[clamp(0.875rem,0.83vw,1rem)] font-medium text-white"> 確認メールの送信先 </p>
                <p className="text-[clamp(0.75rem,0.73vw,0.875rem)] text-white/37">
                    届くリンクを開くと登録が完了します<br/>見つからない場合は迷惑メールフォルダも確認してください
                </p>
                <p className="flex min-h-[clamp(2.5rem,2.34vw,2.8125rem)] w-full items-center justify-end bg-field/27 px-[clamp(0.75rem,0.92vw,1.1rem)] text-[clamp(0.9rem,0.94vw,1.125rem)] font-medium break-all text-white/85"> {email} </p>
            </div>

            <div className="flex w-full flex-col items-end gap-2.5">
                { result && <AuthNotice tone={ result.ok ? "info" : "error" }> {result.text} </AuthNotice> }
                <Button onClick={resend} size="auth" disabled={pending || cooldown.remaining > 0}>
                    { pending && <Spinner/> }
                    { cooldown.remaining > 0 ? `あと${cooldown.remaining}秒で再送可能` : "確認メールを再送する" }
                </Button>
                <p className="text-[clamp(0.75rem,0.73vw,0.875rem)] text-white/37"> 送信後{RESEND_COOLDOWN_SECONDS}秒間は再送できません </p>
            </div>

        </AuthPage>

    );

}
