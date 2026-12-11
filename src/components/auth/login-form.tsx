"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { login } from "@/app/(auth)/actions";
import { loginSchema, type LoginValues } from "@/lib/account/schemas";
import { Button } from "../ui/button";
import { FieldError, FieldGroup } from "../ui/field";
import FormTextField from "./form-text-field";
import OAuthButtons from "./oauth-buttons";
import { AuthCard, AuthErrorNotice, OrDivider } from "./auth-card";

const LoginForm = ( { error }: { error?: string | string[] } ) => {

    const form = useForm<LoginValues>( {
        resolver: zodResolver( loginSchema ),
        defaultValues: { identifier: "", password: "" },
    } );

    const { isSubmitting, errors } = form.formState;

    async function onSubmit( data: LoginValues ) {

        // On success the action redirects
        const result = await login( data );
        if( result && !result.ok ) form.setError( "root", { message: result.error } );

    }

    return (

        <AuthCard
            title="ログイン"
            description="Grinote MVPを利用するには、アカウントが必要です"
            footer={ <Link href="/signup" className="text-center text-blue-600 underline underline-offset-3"> アカウントを持っていない方はこちら </Link> }
        >

            <AuthErrorNotice code={error}/>

            <form id="login-form" onSubmit={form.handleSubmit( onSubmit )}>
                <FieldGroup>
                    <FormTextField control={form.control} name="identifier" id="login-identifier" label="ユーザー名またはメールアドレス" placeholder="grinote_user / user@example.com" autoComplete="username"/>
                    <FormTextField control={form.control} name="password" id="login-password" label="パスワード" type="password" placeholder="パスワードを入力" autoComplete="current-password"/>
                    <Link href="/forgot-password" className="-mt-3 self-end text-xs text-blue-600 underline underline-offset-3"> パスワードをお忘れの方 </Link>
                    { errors.root && <FieldError errors={[ errors.root ]}/> }
                    <Button type="submit" className="w-full" disabled={isSubmitting}> { isSubmitting ? "ログイン中..." : "ログイン" } </Button>
                </FieldGroup>
            </form>

            <OrDivider/>
            <OAuthButtons/>

        </AuthCard>

    );

};

export default LoginForm;
