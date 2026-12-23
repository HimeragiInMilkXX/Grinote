"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { unlinkProvider } from "@/app/account/serverActions";
import { OAUTH_PROVIDERS, PROVIDER_LABELS, type OAuthProvider } from "@/lib/account/config";
import { describeAccountError } from "@/lib/account/errors";
import type { ProviderLink } from "@/lib/account/data";
import { PROVIDER_ICONS, startOAuth } from "../auth/oauth-buttons";
import { confirmDialog } from "../miscellaneous/confirm-dialog";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { AccountSection, LockedHint, PANEL_HINT, useActionMessage } from "./account-section";

const SMALL_BUTTON = "h-[clamp(1.5rem,1.3vw,1.5625rem)] w-full rounded-none px-2 text-[clamp(0.6875rem,0.63vw,0.75rem)] font-normal";

export default function LinkedAccountsCard( { providers, className }: { providers: Record<OAuthProvider, ProviderLink>; className?: string } ) {

    const router = useRouter();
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

    async function unlink( provider: OAuthProvider ) {

        const ok = await confirmDialog( {
            title: `${PROVIDER_LABELS[ provider ]}の連携を解除しますか？`,
            description: `解除すると、${PROVIDER_LABELS[ provider ]}ではログインできなくなります`,
            confirmLabel: "連携を解除",
            cancelLabel: "キャンセル",
            destructive: true,
        } );
        if( !ok ) return;

        setPending( provider );
        setResult( await unlinkProvider( provider ) );
        setPending( null );
        router.refresh();

    }

    return (

        <AccountSection title="連携アカウント" className={className}>

            <div className="flex flex-wrap items-start gap-x-[clamp(1rem,1.25vw,1.5rem)] gap-y-4">

                <ul className="flex w-full min-w-[min(100%,20rem)] flex-col gap-1.5 lg:w-[62%] lg:shrink-0">
                    { OAUTH_PROVIDERS.map( provider => {

                        const Icon = PROVIDER_ICONS[ provider ];
                        const { linked, email, unlinkProblem } = providers[ provider ];
                        const busy = pending === provider;

                        return (
                            <li key={provider} className="flex min-h-14 items-center justify-between gap-3 pl-1.5">
                                <div className="flex min-w-0 items-center gap-2.5">
                                    <Icon className="size-[clamp(1.75rem,2.24vw,2.6875rem)] shrink-0"/>
                                    <div className="flex min-w-0 flex-col gap-1 text-[clamp(0.875rem,0.83vw,1rem)] font-medium">
                                        <p className="text-white"> {PROVIDER_LABELS[ provider ]} </p>
                                        <p className="truncate text-white/37"> { linked ? ( email ?? "連携済み" ) : "未連携" } </p>
                                    </div>
                                </div>

                                <div className="flex w-[clamp(9.5rem,10vw,12rem)] shrink-0 items-center justify-center gap-2.5">
                                    { linked ? (
                                        <>
                                            <span className="flex flex-1 items-center justify-center gap-1 text-[clamp(0.75rem,0.73vw,0.875rem)] font-medium whitespace-nowrap text-teal"><Check className="size-4"/> 連携済み </span>
                                            <LockedHint reason={ unlinkProblem ? <span className="text-xs">{unlinkProblem}</span> : null } className="flex-1">
                                                <Button type="button" variant="destructive" className={SMALL_BUTTON} disabled={ !!unlinkProblem || pending !== null } onClick={() => unlink( provider )}>
                                                    { busy && <Spinner/> }
                                                    連携解除
                                                </Button>
                                            </LockedHint>
                                        </>
                                    ) : (
                                        <Button type="button" className={SMALL_BUTTON} onClick={() => link( provider )} disabled={pending !== null}>
                                            { busy && <Spinner/> }
                                            連携する
                                        </Button>
                                    ) }
                                </div>
                            </li>
                        );

                    } ) }
                </ul>

                <p className={`${PANEL_HINT} min-w-[min(100%,14rem)] flex-1 text-justify leading-[1.075]`}>
                    Google と X を連携すると、そのアカウントでもログインできます。別のGrinoteアカウントで使われているメールアドレスのアカウントは連携できません
                </p>

            </div>

            {node}

        </AccountSection>

    );

}
