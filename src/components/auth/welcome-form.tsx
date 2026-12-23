"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { setInitialUsername } from "@/app/(gate)/actions";
import { usernameFormSchema, type UsernameFormValues } from "@/lib/account/schemas";
import { Button } from "../ui/button";
import { FieldGroup } from "../ui/field";
import FormTextField from "./form-text-field";
import { AuthNotice, AuthPage } from "./auth-shell";

export default function WelcomeForm( { suggestion }: { suggestion: string } ) {

    const form = useForm<UsernameFormValues>( {
        resolver: zodResolver( usernameFormSchema ),
        defaultValues: { username: suggestion },
    } );

    const { isSubmitting, errors } = form.formState;

    async function onSubmit( data: UsernameFormValues ) {

        const result = await setInitialUsername( data );
        if( !result || result.ok ) return;
        form.setError( result.field === "username" ? "username" : "root", { message: result.error } );

    }

    return (

        <AuthPage title="ようこそ、Grinoteへ" description="最後に、あなたのユーザー名を決めましょう">

            <form onSubmit={form.handleSubmit( onSubmit )} className="w-full">
                <FieldGroup className="gap-[clamp(1rem,1.25vw,1.5rem)]">
                    <FormTextField appearance="auth" control={form.control} name="username" id="welcome-username" label="ユーザー名" placeholder="grinote_user" autoComplete="username" hintMode="tooltip"
                        description="3〜20文字の半角英数字と「_」。ログインにも使えます（変更は1か月に1回まで）"/>
                    { errors.root && <AuthNotice tone="error"> {errors.root.message} </AuthNotice> }
                    <Button type="submit" size="auth" disabled={isSubmitting}> { isSubmitting ? "保存中..." : "はじめる" } </Button>
                </FieldGroup>
            </form>

        </AuthPage>

    );

}
