"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { BadgeCheck, CircleAlert } from "lucide-react";
import { requestEmailChange } from "@/app/account/serverActions";
import { resendVerification } from "@/app/(gate)/actions";
import type { Cooldown } from "@/lib/account/data";
import { emailFormSchema, type EmailFormValues } from "@/lib/account/schemas";
import FormTextField from "../auth/form-text-field";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { AccountSection, CooldownNote, useActionMessage } from "./account-section";

type Props = { email: string | null; pendingEmail: string | null; confirmed: boolean; cooldown: Cooldown };

export default function EmailCard( { email, pendingEmail, confirmed, cooldown }: Props ) {

    const router = useRouter();
    const { setResult, node } = useActionMessage();

    const form = useForm<EmailFormValues>( {
        resolver: zodResolver( emailFormSchema ),
        defaultValues: { email: "" },
    } );

    const { isSubmitting } = form.formState;
    const [ resending, startResend ] = useTransition();
    const canChange = confirmed && cooldown.allowed;

    async function onSubmit( data: EmailFormValues ) {

        const result = await requestEmailChange( data );
        if( !result.ok && result.field === "email" ) form.setError( "email", { message: result.error } );
        else setResult( result );
        if( result.ok ) { form.reset( { email: "" } ); router.refresh(); }

    }

    return (

        <AccountSection title="メールアドレス" description="変更は7日に1回まで。新しいアドレスの確認が必要です。">

            <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium break-all"> { email ?? "未登録" } </span>
                { confirmed
                    ? <span className="inline-flex items-center gap-1 text-emerald-700"><BadgeCheck className="size-4"/> 確認済み </span>
                    : <span className="inline-flex items-center gap-1 text-amber-700"><CircleAlert className="size-4"/> 未確認 </span> }
            </div>

            { pendingEmail && (
                <p className="rounded-xl bg-muted/60 p-3 text-sm">
                    <span className="font-medium break-all">{pendingEmail}</span> への変更を確認待ちです。届いたメールのリンクを開いてください。
                </p>
            ) }

            { !confirmed && email && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-muted-foreground"> メールアドレスを確認すると、変更できるようになります。 </p>
                    <Button variant="outline" size="sm" disabled={resending} onClick={() => startResend( async () => setResult( await resendVerification() ) )}>
                        { resending && <Spinner/> }
                        確認メールを送る
                    </Button>
                </div>
            ) }

            <form onSubmit={form.handleSubmit( onSubmit )} className="flex flex-col gap-3">
                <FormTextField control={form.control} name="email" id="account-email" label="新しいメールアドレス" type="email" placeholder="new@example.com" autoComplete="email" disabled={!canChange}/>
                <CooldownNote cooldown={cooldown} label="メールアドレスは7日に1回まで変更できます。"/>
                <div className="flex justify-end">
                    <Button type="submit" disabled={!canChange || isSubmitting}> { isSubmitting ? "送信中..." : "確認メールを送る" } </Button>
                </div>
            </form>

            {node}

        </AccountSection>

    );

}
