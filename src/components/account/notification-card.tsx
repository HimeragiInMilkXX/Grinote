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
import { AccountSection, useActionMessage } from "./account-section";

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
    const items = emails.map( e => ( { value: e.email, label: `${e.email}（${sourceLabel( e.sources )}）` } ) );

    function save() {

        startTransition( async () => {

            const result = await updateNotifications( { enabled: on, email: target || null } );
            setResult( result );
            if( result.ok ) router.refresh();

        } );

    }

    return (

        <AccountSection title="通知" description="Grinoteからのお知らせをメールで受け取るかどうかを選べます。">

            <div className="flex items-center gap-2">
                <Checkbox id="account-notify" checked={on} onCheckedChange={v => setOn( !!v )}/>
                <Label htmlFor="account-notify"> メールで通知を受け取る </Label>
            </div>

            { emails.length > 1 ? (
                <div className="flex flex-col gap-2">
                    <Label> 通知を受け取るメールアドレス </Label>
                    <p className="text-sm text-muted-foreground"> 複数のメールアドレスが連携されています。通知先を1つ選んでください。 </p>
                    <Select items={items} value={target} onValueChange={v => { if( typeof v === "string" ) setTarget( v ); }} disabled={!on}>
                        <SelectTrigger className="w-full" aria-label="通知を受け取るメールアドレス">
                            <SelectValue/>
                        </SelectTrigger>
                        <SelectContent>
                            { items.map( i => <SelectItem key={i.value} value={i.value}> {i.label} </SelectItem> ) }
                        </SelectContent>
                    </Select>
                </div>
            ) : (
                <p className="text-sm text-muted-foreground"> 通知先: <span className="break-all">{ target || "未登録" }</span> </p>
            ) }

            <div className="flex justify-end">
                <Button onClick={save} disabled={!dirty || pending}>
                    { pending && <Spinner/> }
                    保存
                </Button>
            </div>

            {node}

        </AccountSection>

    );

}
