"use client";

import Link from "next/link";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { requestPasswordReset } from "@/app/(auth)/actions";
import { forgotPasswordSchema, type ForgotPasswordValues } from "@/lib/account/schemas";
import { Button } from "../ui/button";
import { FieldError, FieldGroup } from "../ui/field";
import FormTextField from "./form-text-field";
import { AuthCard, AuthInfoNotice } from "./auth-card";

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

        <AuthCard
            title="パスワードの再設定"
            description="登録したユーザー名またはメールアドレス宛てに、再設定用のリンクを送ります（パスワードの変更は7日に1回まで）"
            footer={ <Link href="/login" className="text-center text-blue-600 underline underline-offset-3"> ログイン画面に戻る </Link> }
        >

            { sent && <AuthInfoNotice> {sent} </AuthInfoNotice> }

            <form onSubmit={form.handleSubmit( onSubmit )}>
                <FieldGroup>
                    <FormTextField control={form.control} name="identifier" id="forgot-identifier" label="ユーザー名またはメールアドレス" autoComplete="username"/>
                    { errors.root && <FieldError errors={[ errors.root ]}/> }
                    <Button type="submit" className="w-full" disabled={isSubmitting}> { isSubmitting ? "送信中..." : "再設定メールを送る" } </Button>
                </FieldGroup>
            </form>

        </AuthCard>

    );

}
