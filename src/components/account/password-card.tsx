"use client";

import { useTransition } from "react";
import { sendPasswordChangeEmail } from "@/app/account/serverActions";
import type { Cooldown } from "@/lib/account/data";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { AccountSection, CooldownNote, useActionMessage } from "./account-section";

export default function PasswordCard( { hasPassword, cooldown }: { hasPassword: boolean; cooldown: Cooldown } ) {

    const [ pending, startTransition ] = useTransition();
    const { setResult, node } = useActionMessage();

    return (

        <AccountSection
            title="パスワード"
            description={ hasPassword
                ? "登録中のメールアドレスに変更用のリンクを送ります。変更は7日に1回までです。"
                : "Google・Xでログインしているアカウントです。パスワードを設定すると、ユーザー名やメールアドレスでもログインできます（7日に1回まで）。" }
        >

            <CooldownNote cooldown={cooldown} label="パスワードは7日に1回まで変更できます。"/>

            <div className="flex justify-end">
                <Button variant="outline" disabled={!cooldown.allowed || pending} onClick={() => startTransition( async () => setResult( await sendPasswordChangeEmail() ) )}>
                    { pending && <Spinner/> }
                    { hasPassword ? "パスワード変更メールを送る" : "パスワード設定メールを送る" }
                </Button>
            </div>

            {node}

        </AccountSection>

    );

}
