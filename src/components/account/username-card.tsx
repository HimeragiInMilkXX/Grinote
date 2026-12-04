"use client";

import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { updateUsername } from "@/app/account/serverActions";
import type { Cooldown } from "@/lib/account/data";
import { usernameFormSchema, type UsernameFormValues } from "@/lib/account/schemas";
import FormTextField from "../auth/form-text-field";
import { Button } from "../ui/button";
import { AccountSection, CooldownNote, useActionMessage } from "./account-section";

export default function UsernameCard( { username, cooldown }: { username: string; cooldown: Cooldown } ) {

    const router = useRouter();
    const { setResult, node } = useActionMessage();

    const form = useForm<UsernameFormValues>( {
        resolver: zodResolver( usernameFormSchema ),
        values: { username },
    } );

    const { isSubmitting, isDirty } = form.formState;

    async function onSubmit( data: UsernameFormValues ) {

        if( !window.confirm( `ユーザー名を「${data.username}」に変更しますか？\n次の変更は1か月後までできません。` ) ) return;

        const result = await updateUsername( data );
        if( !result.ok && result.field === "username" ) form.setError( "username", { message: result.error } );
        setResult( result.ok || result.field !== "username" ? result : null );
        if( result.ok ) router.refresh();

    }

    return (

        <AccountSection title="ユーザー名" description="ログインにも使えます。変更は1か月に1回までです。">

            <form onSubmit={form.handleSubmit( onSubmit )} className="flex flex-col gap-3">
                <FormTextField control={form.control} name="username" id="account-username" label="ユーザー名" autoComplete="username"
                    description="3〜20文字の半角英数字と「_」" disabled={!cooldown.allowed}/>
                <CooldownNote cooldown={cooldown} label="ユーザー名は1か月に1回まで変更できます。"/>
                <div className="flex justify-end">
                    <Button type="submit" disabled={!cooldown.allowed || !isDirty || isSubmitting}> { isSubmitting ? "保存中..." : "変更する" } </Button>
                </div>
            </form>

            {node}

        </AccountSection>

    );

}
