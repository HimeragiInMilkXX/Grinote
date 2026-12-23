"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { login } from "@/app/(auth)/actions";
import { loginSchema, type LoginValues } from "@/lib/account/schemas";
import { Button } from "../ui/button";
import { FieldGroup } from "../ui/field";
import FormTextField from "./form-text-field";
import OAuthButtons from "./oauth-buttons";
import AuthErrorScreen from "./auth-error-screen";
import { AuthLink, AuthNotice, AuthPage } from "./auth-shell";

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

    // /auth/callback and /auth/confirm send their failures here (?error=…)
    if( error ) return <AuthErrorScreen code={error}/>;

    return (

        <AuthPage
            title="お帰りなさい！"
            description="Grinote MVPを利用するには、アカウントが必要です"
            watermarks="login"
            footer={
                <>
                    <OAuthButtons variant="tile" caption="ほかのログイン方法" label={ p => `${p}でログイン` }/>
                    <AuthLink href="/signup"> アカウントを持っていない方はこちら </AuthLink>
                </>
            }
        >

            <form id="login-form" onSubmit={form.handleSubmit( onSubmit )} className="w-full">
                <FieldGroup className="gap-[clamp(1rem,1.25vw,1.5rem)]">
                    <FormTextField appearance="auth" control={form.control} name="identifier" id="login-identifier" label="ユーザー名またはメールアドレス" placeholder="grinote_user / user@example.com" autoComplete="username"/>
                    <FormTextField appearance="auth" control={form.control} name="password" id="login-password" label="パスワード" type="password" placeholder="パスワードを入力" autoComplete="current-password"/>
                    <div className="-mt-2 flex justify-end"> <AuthLink href="/forgot-password"> パスワードをお忘れの方 </AuthLink> </div>
                    { errors.root && <AuthNotice tone="error"> {errors.root.message} </AuthNotice> }
                    <Button type="submit" size="auth" disabled={isSubmitting}> { isSubmitting ? "ログイン中..." : "ログイン" } </Button>
                </FieldGroup>
            </form>

        </AuthPage>

    );

};

export default LoginForm;
