"use client";

import { useTransition } from "react";
import { sendPasswordChangeEmail } from "@/app/account/serverActions";
import type { Cooldown } from "@/lib/account/data";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { AccountSection, LockedHint, lockedReason, PANEL_BUTTON, PANEL_BUTTON_DARK, useActionMessage } from "./account-section";

export default function PasswordCard( { hasPassword, cooldown }: { hasPassword: boolean; cooldown: Cooldown } ) {

    const [ pending, startTransition ] = useTransition();
    const { setResult, node } = useActionMessage();

    const reason = lockedReason( "パスワードは7日に1回まで変更できます", cooldown );
    const label = hasPassword ? "パスワード変更メールを送る" : "パスワード設定メールを送る";
    const send = () => startTransition( async () => setResult( await sendPasswordChangeEmail() ) );

    // Google / X only: Figma `Card / OAuthNoPasswordSetup`
    if( !hasPassword ) return (

        <AccountSection title="パスワード">

            <p className="text-[clamp(0.8125rem,0.83vw,1rem)] text-white/80">
                Google・Xでログインしているアカウントです<br/>
                パスワードを設定すると、ユーザー名やメールアドレスでもログインできます（7日に1回まで）
            </p>

            <LockedHint reason={reason} className="w-fit">
                <Button type="button" className={`${PANEL_BUTTON} rounded-lg`} disabled={!cooldown.allowed || pending} onClick={send}>
                    { pending && <Spinner/> }
                    {label}
                </Button>
            </LockedHint>

            {node}

        </AccountSection>

    );

    return (

        <AccountSection
            title="パスワード"
            action={
                <div className="flex flex-wrap items-center justify-end gap-x-[clamp(0.75rem,1.25vw,1.5rem)] gap-y-2">
                    <p className="text-[clamp(0.8125rem,0.83vw,1rem)] text-white/37">
                        <span className="tracking-[0.17em]">{ cooldown.allowed ? "1/1" : "0/1" }</span>（7日に1回の変更）
                    </p>
                    <LockedHint reason={reason}>
                        <Button type="button" variant="secondary" className={`${PANEL_BUTTON} ${PANEL_BUTTON_DARK}`} disabled={!cooldown.allowed || pending} onClick={send}>
                            { pending && <Spinner/> }
                            {label}
                        </Button>
                    </LockedHint>
                </div>
            }
        >

            {node}

        </AccountSection>

    );

}
