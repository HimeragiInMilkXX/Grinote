import Link from "next/link";
import AppBackground, { type Watermark } from "@/components/layout/app-background";
import AuthMenu from "@/components/auth/auth-menu";

const WATERMARKS: readonly Watermark[] = [
    { text: "GRINOTE GRINOTE", left: "19.7%", top: "55.6%" },
    { text: "PAGE NOT FOUND", left: "36.3%", top: "38.4%" },
];

/** Figma `Page / System / NotFound` (2246:7581). */
export default function NotFound() {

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
                <div className="flex w-full max-w-[660px] flex-col items-end gap-[clamp(1rem,1.04vw,1.25rem)] text-right">
                    <p className="text-[clamp(4rem,5vw,6rem)] leading-none font-black text-destructive">404</p>
                    <h1 className="text-[clamp(1.75rem,2.5vw,3rem)] leading-normal font-medium text-white">
                        ページが見つかりません
                    </h1>
                    <p className="text-[clamp(0.875rem,0.94vw,1.125rem)] leading-normal text-white/85">
                        URLが間違っているか、ページが移動または削除された可能性があります
                    </p>
                    <div className="h-2 shrink-0" aria-hidden />
                    <Link
                        href="/dashboard"
                        className="inline-flex h-[clamp(2.75rem,2.92vw,3.5rem)] min-w-[clamp(12rem,15.1vw,18.125rem)] items-center justify-center bg-deep px-[clamp(1.25rem,1.67vw,2rem)] text-[clamp(1rem,1.25vw,1.5rem)] font-bold text-white whitespace-nowrap outline-none transition-colors hover:bg-selected focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                        ダッシュボードへ戻る
                    </Link>
                </div>
            </main>
        </div>
    );

}
