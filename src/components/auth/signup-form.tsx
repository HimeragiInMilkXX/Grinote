"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { signup } from "@/app/(auth)/actions";
import { signupSchema, type SignupValues } from "@/lib/account/schemas";
import { Button } from "../ui/button";
import { FieldGroup } from "../ui/field";
import FormTextField from "./form-text-field";
import OAuthButtons from "./oauth-buttons";
import AuthErrorScreen from "./auth-error-screen";
import { AuthLink, AuthNotice, AuthPage } from "./auth-shell";

export const PASSWORD_HINT = (
    <ul className="ml-5 list-disc">
        <li> 8〜20文字 </li>
        <li> 大文字・小文字・数字・記号をそれぞれ1文字以上 </li>
    </ul>
);

const SignupForm = ( { error }: { error?: string | string[] } ) => {

    const [ notice, setNotice ] = useState<string | null>( null );

    const form = useForm<SignupValues>( {
        resolver: zodResolver( signupSchema ),
        defaultValues: { username: "", email: "", password: "", confirmPassword: "" },
    } );

    const { isSubmitting, errors } = form.formState;

    async function onSubmit( data: SignupValues ) {

        setNotice( null );
        // On success the action redirects to /verify
        const result = await signup( data );
        if( !result ) return;
        if( result.ok ) { setNotice( result.message ?? null ); return; }

        if( result.field === "username" || result.field === "email" ) form.setError( result.field, { message: result.error } );
        else form.setError( "root", { message: result.error } );

    }

    if( error ) return <AuthErrorScreen code={error}/>;

    return (

        <AuthPage
            title="ようこそ！"
            description="アカウントを作って、Grinote MVPを利用し始めましょう"
            watermarks="signup"
            footer={
                <>
                    <OAuthButtons variant="tile" caption="ほかの登録方法" label={ p => `${p}で登録` }/>
                    <AuthLink href="/login"> すでにアカウントを持っている方はこちら </AuthLink>
                </>
            }
        >

            <form id="signup-form" onSubmit={form.handleSubmit( onSubmit )} className="w-full">
                <FieldGroup className="gap-[clamp(1rem,1.25vw,1.5rem)]">
                    <FormTextField appearance="auth" control={form.control} name="username" id="signup-username" label="ユーザー名" placeholder="grinote_user" autoComplete="username" hintMode="tooltip"
                        description="3〜20文字の半角英数字と「_」。ログインにも使えます（変更は1か月に1回まで）"/>
                    <FormTextField appearance="auth" control={form.control} name="email" id="signup-email" label="メールアドレス" type="email" placeholder="user@example.com" autoComplete="email" hintMode="tooltip"
                        description="登録を完了するための確認メールが届きます"/>
                    <FormTextField appearance="auth" control={form.control} name="password" id="signup-password" label="パスワード" type="password" placeholder="パスワードを入力" autoComplete="new-password" description={PASSWORD_HINT} hintMode="tooltip"/>
                    <FormTextField appearance="auth" control={form.control} name="confirmPassword" id="signup-confirm" label="パスワード（確認）" type="password" placeholder="もう一度パスワードを入力" autoComplete="new-password"/>
                    { notice && <AuthNotice> {notice} </AuthNotice> }
                    { errors.root && <AuthNotice tone="error"> {errors.root.message} </AuthNotice> }
                    <Button type="submit" size="auth" disabled={isSubmitting}> { isSubmitting ? "作成中..." : "アカウントを作成" } </Button>
                </FieldGroup>
            </form>

        </AuthPage>

    );

};

export default SignupForm;
