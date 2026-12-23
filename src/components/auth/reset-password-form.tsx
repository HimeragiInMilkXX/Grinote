"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { updatePassword } from "@/app/(gate)/actions";
import { formatDateTimeJa } from "@/lib/account/rules";
import { newPasswordSchema, type NewPasswordValues } from "@/lib/account/schemas";
import { Button, buttonVariants } from "../ui/button";
import { FieldGroup } from "../ui/field";
import FormTextField from "./form-text-field";
import { AuthNotice, AuthPage } from "./auth-shell";
import { PASSWORD_HINT } from "./signup-form";

export default function ResetPasswordForm( { lockedUntil }: { lockedUntil: string | null } ) {

    const form = useForm<NewPasswordValues>( {
        resolver: zodResolver( newPasswordSchema ),
        defaultValues: { password: "", confirmPassword: "" },
    } );

    const { isSubmitting, errors } = form.formState;

    async function onSubmit( data: NewPasswordValues ) {

        const result = await updatePassword( data );
        if( result && !result.ok ) form.setError( "root", { message: result.error } );

    }

    if( lockedUntil ) return (

        <AuthPage title="パスワードの再設定">
            <AuthNotice tone="error"> {`パスワードは7日に1回まで変更できます。次に変更できるのは ${formatDateTimeJa( lockedUntil )} です。`} </AuthNotice>
            <Link href="/dashboard" className={buttonVariants( { variant: "secondary", size: "auth" } )}> ダッシュボードへ </Link>
        </AuthPage>

    );

    return (

        <AuthPage title="パスワードの再設定" description="新しいパスワードを入力してください（変更は7日に1回まで）">

            <form onSubmit={form.handleSubmit( onSubmit )} className="w-full">
                <FieldGroup className="gap-[clamp(1rem,1.25vw,1.5rem)]">
                    <FormTextField appearance="auth" control={form.control} name="password" id="reset-password" label="新しいパスワード" type="password" placeholder="新しいパスワードを入力" autoComplete="new-password" description={PASSWORD_HINT} hintMode="tooltip"/>
                    <FormTextField appearance="auth" control={form.control} name="confirmPassword" id="reset-confirm" label="新しいパスワード（確認）" type="password" placeholder="もう一度新しいパスワードを入力" autoComplete="new-password"/>
                    { errors.root && <AuthNotice tone="error"> {errors.root.message} </AuthNotice> }
                    <Button type="submit" size="auth" disabled={isSubmitting}> { isSubmitting ? "変更中..." : "パスワードを変更" } </Button>
                </FieldGroup>
            </form>

        </AuthPage>

    );

}
