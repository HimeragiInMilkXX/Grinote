"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/utils/supabase/client";
import { describeAccountError } from "@/lib/account/errors";
import { OAUTH_PROVIDERS, PROVIDER_LABELS, type OAuthProvider } from "@/lib/account/config";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { GoogleIcon, XIcon } from "./brand-icons";
import { cn } from "@/lib/utils";

export const PROVIDER_ICONS: Record<OAuthProvider, ( p: React.SVGProps<SVGSVGElement> ) => React.ReactElement> = {
    google: GoogleIcon,
    x: XIcon,
};

/**
 * Starts Google / X through Supabase in the browser (PKCE; the verifier cookie is read by /auth/callback).
 * `signin` signs in or signs up; `link` adds the identity to the signed-in user (needs manual linking on).
 */
export async function startOAuth( provider: OAuthProvider, mode: "signin" | "link", next: string, from?: string ) {

    const supabase = createClient();
    const callback = new URL( "/auth/callback", window.location.origin );
    callback.searchParams.set( "next", next );
    if( mode === "link" ) callback.searchParams.set( "link", provider );
    // Page that shows a failure (default: /login for sign-in, /account for linking)
    if( from ) callback.searchParams.set( "from", from );

    const options = {
        redirectTo: callback.toString(),
        queryParams: provider === "google" ? { prompt: "select_account" } : undefined,
    };

    const { error } = mode === "link"
        ? await supabase.auth.linkIdentity( { provider, options } )
        : await supabase.auth.signInWithOAuth( { provider, options } );

    if( error ) throw error;

}

type OAuthButtonsProps = {
    mode?: "signin" | "link";
    next?: string;
    from?: string;
    providers?: readonly OAuthProvider[];
    label?: ( provider: string ) => string;
    className?: string;
};

export default function OAuthButtons( { mode = "signin", next = "/dashboard", from, providers = OAUTH_PROVIDERS, label = p => `${p}で続ける`, className }: OAuthButtonsProps ) {

    const [ pending, setPending ] = useState<OAuthProvider | null>( null );

    async function onClick( provider: OAuthProvider ) {

        setPending( provider );
        try {

            await startOAuth( provider, mode, next, from );
            // The browser leaves for the provider; keep the spinner

        } catch( e ) {

            toast.error( describeAccountError( e, `${PROVIDER_LABELS[ provider ]}との接続に失敗しました。` ) );
            setPending( null );

        }

    }

    return (

        <div className={cn( "flex flex-col gap-2", className )}>
            { providers.map( provider => {

                const Icon = PROVIDER_ICONS[ provider ];
                return (
                    <Button key={provider} type="button" variant="outline" className="w-full" disabled={pending !== null} onClick={() => onClick( provider )}>
                        { pending === provider ? <Spinner/> : <Icon className="size-4"/> }
                        { label( PROVIDER_LABELS[ provider ] ) }
                    </Button>
                );

            } ) }
        </div>

    );

}
