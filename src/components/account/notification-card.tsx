"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateNotifications } from "@/app/account/serverActions";
import { PROVIDER_LABELS } from "@/lib/account/config";
import type { LinkedEmail } from "@/lib/account/rules";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Spinner } from "../ui/spinner";
import { AccountSection, PANEL_BUTTON, PANEL_BUTTON_DARK, PANEL_HINT, PANEL_LABEL, useActionMessage } from "./account-section";

function sourceLabel( sources: string[] ): string {

    const names = sources.filter( s => s !== "account" && s !== "email" ).map( s => PROVIDER_LABELS[ s as keyof typeof PROVIDER_LABELS ] ?? s );
    return sources.includes( "account" ) ? [ "メイン", ...names ].join( "・" ) : names.join( "・" );

}

type Props = { enabled: boolean; email: string | null; emails: LinkedEmail[] };

export default function NotificationCard( { enabled, email, emails }: Props ) {

    const router = useRouter();
    const [ on, setOn ] = useState( enabled );
    const [ target, setTarget ] = useState( email ?? emails[ 0 ]?.email ?? "" );
    const [ pending, startTransition ] = useTransition();
    const { setResult, node } = useActionMessage();

    const dirty = on !== enabled || ( target !== ( email ?? "" ) && target !== "" );
    // the source note ("メイン・Google") stays in the select list only
    const items = emails.map( e => ( { value: e.email, label: `${e.email}（${sourceLabel( e.sources )}）` } ) );

    function save() {

        startTransition( async () => {

            const result = await updateNotifications( { enabled: on, email: target || null } );
            setResult( result );
            if( result.ok ) router.refresh();

        } );

    }

    return (

        <AccountSection
            title="メール通知"
            action={
                <div className="flex items-center gap-1.5">
                    <Checkbox id="account-notify" checked={on} onCheckedChange={v => setOn( !!v )}/>
                    <Label htmlFor="account-notify" className="text-[clamp(0.875rem,0.83vw,1rem)] font-medium"> メールで通知を受け取る </Label>
                </div>
            }
        >

            <div className="flex flex-col gap-2.5">

                <p className={PANEL_LABEL} id="account-notify-label"> 通知を受け取るメールアドレス </p>

                { emails.length > 1 ? (
                    <>
                        <p className={PANEL_HINT}> 複数のメールアドレスが連携されています。通知先を1つ選んでください </p>
                        <div className="flex items-start gap-[clamp(0.5rem,0.83vw,1rem)]">
                            <Select items={items} value={target} onValueChange={v => { if( typeof v === "string" ) setTarget( v ); }} disabled={!on}>
                                <SelectTrigger aria-labelledby="account-notify-label" className="h-[clamp(2.5rem,2.34vw,2.8125rem)] min-w-0 flex-1 rounded-none border-0 bg-field/56 px-[clamp(0.75rem,0.92vw,1.1rem)] text-[clamp(0.875rem,0.83vw,1rem)] font-medium">
                                    <SelectValue/>
                                </SelectTrigger>
                                <SelectContent>
                                    { items.map( i => <SelectItem key={i.value} value={i.value}> {i.label} </SelectItem> ) }
                                </SelectContent>
                            </Select>
                            <Button type="button" variant="secondary" className={`${PANEL_BUTTON} ${PANEL_BUTTON_DARK} min-w-[clamp(5rem,5.8vw,7rem)]`} onClick={save} disabled={!dirty || pending}>
                                { pending && <Spinner/> }
                                保存
                            </Button>
                        </div>
                    </>
                ) : (
                    <div className="flex items-center justify-between gap-[clamp(0.5rem,0.83vw,1rem)]">
                        <p className="min-w-0 text-[clamp(0.875rem,0.83vw,1rem)] font-medium break-all"> { target || "未登録" } </p>
                        <Button type="button" variant="secondary" className={`${PANEL_BUTTON} ${PANEL_BUTTON_DARK} min-w-[clamp(5rem,5.8vw,7rem)]`} onClick={save} disabled={!dirty || pending}>
                            { pending && <Spinner/> }
                            保存
                        </Button>
                    </div>
                ) }

            </div>

            {node}

        </AccountSection>

    );

}
