"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { requestPasswordReset } from "@/app/(auth)/actions";
import { forgotPasswordSchema, type ForgotPasswordValues } from "@/lib/account/schemas";
import { Button } from "../ui/button";
import { FieldGroup } from "../ui/field";
import FormTextField from "./form-text-field";
import { AuthLink, AuthNotice, AuthPage } from "./auth-shell";

export default function ForgotPasswordForm() {

    const [ sent, setSent ] = useState<string | null>( null );

    const form = useForm<ForgotPasswordValues>( {
        resolver: zodResolver( forgotPasswordSchema ),
        defaultValues: { identifier: "" },
    } );

    const { isSubmitting, errors } = form.formState;

    async function onSubmit( data: ForgotPasswordValues ) {

        const result = await requestPasswordReset( data );
        if( result.ok ) setSent( result.message ?? "送信しました。" );
        else form.setError( "root", { message: result.error } );

    }

    return (

        <AuthPage
            title="パスワードの再設定"
            description="登録したユーザー名またはメールアドレス宛てに、再設定用のリンクを送ります（パスワードの変更は7日に1回まで）"
            footer={ <AuthLink href="/login"> ログイン画面に戻る </AuthLink> }
        >

            <form onSubmit={form.handleSubmit( onSubmit )} className="w-full">
                <FieldGroup className="gap-[clamp(1rem,1.25vw,1.5rem)]">
                    <FormTextField appearance="auth" control={form.control} name="identifier" id="forgot-identifier" label="ユーザー名またはメールアドレス" autoComplete="username"/>
                    { sent && <AuthNotice> {sent} </AuthNotice> }
                    { errors.root && <AuthNotice tone="error"> {errors.root.message} </AuthNotice> }
                    <Button type="submit" size="auth" disabled={isSubmitting}> { isSubmitting ? "送信中..." : "再設定メールを送る" } </Button>
                </FieldGroup>
            </form>

        </AuthPage>

    );

}
