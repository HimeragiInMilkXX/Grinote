"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { OAUTH_PROVIDERS, PROVIDER_LABELS, type OAuthProvider } from "@/lib/account/config";
import { describeAccountError } from "@/lib/account/errors";
import type { ProviderLink } from "@/lib/account/data";
import { PROVIDER_ICONS, startOAuth } from "../auth/oauth-buttons";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { AccountSection, useActionMessage } from "./account-section";

export default function LinkedAccountsCard( { providers }: { providers: Record<OAuthProvider, ProviderLink> } ) {

    const [ pending, setPending ] = useState<OAuthProvider | null>( null );
    const { setResult, node } = useActionMessage();

    async function link( provider: OAuthProvider ) {

        setPending( provider );
        try {

            await startOAuth( provider, "link", "/account" );

        } catch( e ) {

            setResult( { ok: false, error: describeAccountError( e, `${PROVIDER_LABELS[ provider ]}と連携できませんでした。` ) } );
            setPending( null );

        }

    }

    return (

        <AccountSection title="連携アカウント" description="Google と X を連携すると、そのアカウントでもログインできます。別のGrinoteアカウントで使われているメールアドレスのアカウントは連携できません。">

            <ul className="flex flex-col divide-y">
                { OAUTH_PROVIDERS.map( provider => {

                    const Icon = PROVIDER_ICONS[ provider ];
                    const { linked, email } = providers[ provider ];
                    return (
                        <li key={provider} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                            <Icon className="size-5 shrink-0"/>
                            <div className="min-w-0 flex-1">
                                <p className="font-medium"> {PROVIDER_LABELS[ provider ]} </p>
                                <p className="truncate text-sm text-muted-foreground"> { linked ? ( email ?? "連携済み" ) : "未連携" } </p>
                            </div>
                            { linked
                                ? <span className="inline-flex items-center gap-1 text-sm text-emerald-700"><Check className="size-4"/> 連携済み </span>
                                : (
                                    <Button variant="outline" size="sm" onClick={() => link( provider )} disabled={pending !== null}>
                                        { pending === provider && <Spinner/> }
                                        連携する
                                    </Button>
                                ) }
                        </li>
                    );

                } ) }
            </ul>

            {node}

        </AccountSection>

    );

}
