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
    /** `button`: full-width text buttons (account page). `tile`: the auth screens' 36px icon tiles after a caption. */
    variant?: "button" | "tile";
    /** Caption before the tiles (`tile` only), e.g. 「ほかのログイン方法」. */
    caption?: string;
    mode?: "signin" | "link";
    next?: string;
    from?: string;
    providers?: readonly OAuthProvider[];
    label?: ( provider: string ) => string;
    className?: string;
};

export default function OAuthButtons( { variant = "button", caption, mode = "signin", next = "/dashboard", from, providers = OAUTH_PROVIDERS, label = p => `${p}で続ける`, className }: OAuthButtonsProps ) {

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

    if( variant === "tile" ) return (

        <div className={cn( "flex items-center justify-end gap-4", className )}>
            { caption && <span className="text-[clamp(0.75rem,0.73vw,0.875rem)] text-white/37"> {caption} </span> }
            { providers.map( provider => {

                const Icon = PROVIDER_ICONS[ provider ];
                const text = label( PROVIDER_LABELS[ provider ] );
                return (
                    <button
                        key={provider}
                        type="button"
                        aria-label={text}
                        title={text}
                        disabled={pending !== null}
                        onClick={() => onClick( provider )}
                        className="flex size-9 cursor-pointer items-center justify-center bg-background text-white outline-none transition-opacity hover:opacity-80 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        { pending === provider ? <Spinner className="size-5 text-primary"/> : <Icon className="size-[1.4rem]"/> }
                    </button>
                );

            } ) }
        </div>

    );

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
