"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { requestEmailChange, resendEmailChange } from "@/app/account/serverActions";
import type { Cooldown } from "@/lib/account/data";
import type { LinkedEmail } from "@/lib/account/rules";
import { emailFormSchema, type EmailFormValues } from "@/lib/account/schemas";
import FormTextField from "../auth/form-text-field";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { AccountSection, emailSourceNote, LockedHint, lockedReason, PANEL_BUTTON, PANEL_BUTTON_DARK, PANEL_HINT, PANEL_LABEL, useActionMessage } from "./account-section";

type Props = { emails: LinkedEmail[]; pendingEmail: string | null; confirmed: boolean; cooldown: Cooldown };

export default function EmailCard( { emails, pendingEmail, confirmed, cooldown }: Props ) {

    const router = useRouter();
    const { setResult, node } = useActionMessage();

    const form = useForm<EmailFormValues>( {
        resolver: zodResolver( emailFormSchema ),
        defaultValues: { email: "" },
    } );

    const { isSubmitting } = form.formState;
    const [ resending, startResend ] = useTransition();
    const canChange = confirmed && cooldown.allowed;
    const reason = !confirmed
        ? <span className="text-xs"> メールアドレスを確認すると、変更できるようになります </span>
        : lockedReason( "メールアドレスは7日に1回まで変更できます", cooldown );

    // an address that isn't confirmed yet is not listed (it is neither a verified email nor usable for notifications)
    const verified = emails.filter( e => confirmed || e.sources.some( s => s !== "account" ) );

    async function onSubmit( data: EmailFormValues ) {

        const result = await requestEmailChange( data );
        if( !result.ok && result.field === "email" ) form.setError( "email", { message: result.error } );
        else setResult( result );
        if( result.ok ) { form.reset( { email: "" } ); router.refresh(); }

    }

    return (

        <AccountSection title="メールアドレス">

            <div className="flex flex-wrap items-start gap-x-[clamp(1rem,1.56vw,1.875rem)] gap-y-4 pl-2">

                <div className="flex shrink-0 flex-col gap-2.5">
                    <p className={PANEL_LABEL}> 確認済みのメール </p>
                    <ul className="flex flex-col gap-2.5 text-[clamp(0.875rem,0.83vw,1rem)] font-medium">
                        { verified.length > 0
                            ? verified.map( e => <li key={e.email} className="break-all">・{e.email}{ emailSourceNote( e.sources ) }</li> )
                            : <li className="text-white/60"> なし </li> }
                    </ul>
                </div>

                <form onSubmit={form.handleSubmit( onSubmit )} className="flex min-w-[min(100%,16rem)] flex-1 flex-col gap-2.5">

                    <label htmlFor="account-email" className={PANEL_LABEL}> 新しいメールアドレス </label>

                    <LockedHint reason={ canChange ? null : reason } className="flex items-start gap-[clamp(0.5rem,0.83vw,1rem)]">
                        <div className="min-w-0 flex-1">
                            <FormTextField control={form.control} name="email" id="account-email" label="新しいメールアドレス" hideLabel appearance="panel" type="email" placeholder="new@example.com" autoComplete="email" disabled={!canChange}/>
                        </div>
                        <Button type="submit" variant="secondary" className={`${PANEL_BUTTON} ${PANEL_BUTTON_DARK}`} disabled={!canChange || isSubmitting}>
                            { isSubmitting ? "送信中..." : "確認メールを送る" }
                        </Button>
                    </LockedHint>

                    <p className={PANEL_HINT}> 変更は7日に1回まで。新しいアドレスの確認が必要です </p>

                </form>

            </div>

            { pendingEmail && (
                <div className="flex flex-col items-start gap-2.5 border border-warning/70 bg-selected p-3.5">
                    <p className="text-[clamp(0.8125rem,0.83vw,1rem)] text-white/90">
                        <span className="font-medium break-all">{pendingEmail}</span> への変更を確認待ちです<br/>届いたメールのリンクを開いてください
                    </p>
                    <Button type="button" variant="secondary" className="rounded-lg bg-deep px-4 font-semibold hover:bg-field/40" disabled={resending} onClick={() => startResend( async () => setResult( await resendEmailChange() ) )}>
                        { resending && <Spinner/> }
                        確認メールを再送する
                    </Button>
                </div>
            ) }

            {node}

        </AccountSection>

    );

}
