import AppBackground from "@/components/layout/app-background";

/** Figma `Page / System / Loading / DarkRight` (2246:7610). */
const LoadingPage = () => (
    <div role="status" aria-label="読み込み中" className="relative isolate h-dvh w-full overflow-hidden">
        <AppBackground variant="TwoToneSplit" />

        {/* eslint-disable @next/next/no-img-element */}
        <img
            src="/shell/nav/logo.svg"
            alt=""
            aria-hidden
            className="absolute top-[clamp(1rem,5.93vh,4rem)] left-[clamp(1rem,4.22vw,5rem)] z-10 w-[clamp(2.25rem,3.125vw,3.75rem)]"
        />

        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 lg:left-[75%]">
            <img
                src="/shell/loading-spinner.svg"
                alt=""
                aria-hidden
                className="size-[clamp(10rem,19.58vw,23.5rem)] animate-spin motion-reduce:animate-none"
            />
        </div>
        {/* eslint-enable @next/next/no-img-element */}

        <span className="sr-only">読み込み中…</span>
    </div>
);

export default LoadingPage;
