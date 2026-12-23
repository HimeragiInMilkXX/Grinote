"use client";

import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { updateUsername } from "@/app/account/serverActions";
import type { Cooldown } from "@/lib/account/data";
import { usernameFormSchema, type UsernameFormValues } from "@/lib/account/schemas";
import { confirmDialog } from "../miscellaneous/confirm-dialog";
import FormTextField from "../auth/form-text-field";
import { Button } from "../ui/button";
import { AccountSection, LockedHint, lockedReason, PANEL_BUTTON, PANEL_BUTTON_DARK, useActionMessage } from "./account-section";

export default function UsernameCard( { username, cooldown }: { username: string; cooldown: Cooldown } ) {

    const router = useRouter();
    const { setResult, node } = useActionMessage();

    const form = useForm<UsernameFormValues>( {
        resolver: zodResolver( usernameFormSchema ),
        values: { username },
    } );

    const { isSubmitting, isDirty } = form.formState;

    async function onSubmit( data: UsernameFormValues ) {

        const ok = await confirmDialog( {
            title: `ユーザー名を「${data.username}」に変更しますか？`,
            description: "次の変更は1か月後までできません",
            confirmLabel: "変更する",
            cancelLabel: "キャンセル",
        } );
        if( !ok ) return;

        const result = await updateUsername( data );
        if( !result.ok && result.field === "username" ) form.setError( "username", { message: result.error } );
        setResult( result.ok || result.field !== "username" ? result : null );
        if( result.ok ) router.refresh();

    }

    return (

        <AccountSection title="ユーザー名" description="ログインにも使えます。変更は1か月に1回までです">

            <form onSubmit={form.handleSubmit( onSubmit )} className="flex min-h-0 flex-1 flex-col">

                <LockedHint reason={ lockedReason( "ユーザー名は1か月に1回まで変更できます", cooldown ) } className="flex flex-1 flex-col gap-[clamp(0.5rem,0.83vw,1rem)]">
                    <FormTextField control={form.control} name="username" id="account-username" label="ユーザー名" hideLabel appearance="panel" autoComplete="username"
                        hintMode="tooltip" description="3〜20文字の半角英数字と「_」" disabled={!cooldown.allowed}/>
                    <Button type="submit" variant="secondary" className={`${PANEL_BUTTON} ${PANEL_BUTTON_DARK} min-h-[clamp(2.5rem,2.34vw,2.8125rem)] flex-1`} disabled={!cooldown.allowed || !isDirty || isSubmitting}>
                        { isSubmitting ? "保存中..." : "変更する" }
                    </Button>
                </LockedHint>

            </form>

            {node}

        </AccountSection>

    );

}
