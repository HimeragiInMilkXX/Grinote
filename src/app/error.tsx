"use client";

import { useEffect } from "react";
import Link from "next/link";
import { CircleAlert } from "lucide-react";
import AppBackground, { type Watermark } from "@/components/layout/app-background";
import AuthMenu from "@/components/auth/auth-menu";

const WATERMARKS: readonly Watermark[] = [
    { text: "GRINOTE GRINOTE", left: "19.7%", top: "55.6%" },
    { text: "ERROR ERROR", left: "34.1%", top: "56.0%" },
];

/** Figma `Page / System / Error` (2246:7555). */
export default function ErrorPage( { error, reset }: { error: Error & { digest?: string }; reset: () => void } ) {

    useEffect( () => {

        console.error( error );

    }, [ error ] );

    return (
        <div className="relative isolate min-h-dvh overflow-hidden">
            <AppBackground watermarks={WATERMARKS} />

            <Link
                href="/"
                aria-label="Grinote サイトトップ"
                className="absolute top-[clamp(1rem,5.93vh,4rem)] left-[clamp(1rem,4.22vw,5rem)] z-20 w-[clamp(2.25rem,3.125vw,3.75rem)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="block w-full" />
            </Link>

            <AuthMenu />

            <main className="relative flex min-h-dvh items-center justify-center px-6 py-24 lg:justify-end lg:pr-[clamp(2.5rem,4.22vw,5.0625rem)]">
                <div className="flex w-full max-w-[600px] flex-col items-end gap-[clamp(1.25rem,1.46vw,1.75rem)] text-right">
                    <div className="flex items-center justify-end gap-[clamp(0.75rem,0.83vw,1rem)]">
                        <CircleAlert aria-hidden className="size-[clamp(2rem,2.5vw,3rem)] shrink-0 text-destructive" strokeWidth={2} />
                        <h1 className="text-[clamp(1.75rem,2.5vw,3rem)] leading-normal font-medium text-white">
                            問題が発生しました
                        </h1>
                    </div>

                    <div className="text-[clamp(0.875rem,0.94vw,1.125rem)] leading-normal text-white/85">
                        <p>しばらくしてからもう一度お試しください</p>
                        <p>解決しない場合はページを再読み込みしてください</p>
                    </div>

                    <div className="flex flex-wrap justify-end gap-[clamp(0.75rem,1.04vw,1.25rem)]">
                        <button
                            type="button"
                            onClick={() => window.location.assign( "/dashboard" )}
                            className="inline-flex h-[clamp(2.75rem,2.92vw,3.5rem)] min-w-[clamp(11rem,14.3vw,17.2rem)] cursor-pointer items-center justify-center bg-deep px-[clamp(1.25rem,1.67vw,2rem)] text-[clamp(1rem,1.25vw,1.5rem)] font-bold text-white whitespace-nowrap outline-none transition-colors hover:bg-selected focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                            ダッシュボードへ戻る
                        </button>
                        <button
                            type="button"
                            onClick={reset}
                            className="inline-flex h-[clamp(2.75rem,2.92vw,3.5rem)] min-w-[clamp(9rem,11.5vw,13.75rem)] cursor-pointer items-center justify-center bg-teal px-[clamp(1.25rem,1.67vw,2rem)] text-[clamp(1rem,1.25vw,1.5rem)] font-bold text-white whitespace-nowrap outline-none transition-opacity hover:bg-teal/85 focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                            もう一度試す
                        </button>
                    </div>
                </div>
            </main>
        </div>
    );

}
