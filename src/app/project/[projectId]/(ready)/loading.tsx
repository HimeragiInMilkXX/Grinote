import AppBackground from "@/components/layout/app-background";

/**
 * Shown inside the project shell (navigation and assistant stay) while the next page loads.
 * Figma `Page / System / Loading / LightLeft` (2246:7601), omitting the top-left flame logo because the sidebar stays mounted.
 */
const ProjectPageLoading = () => (
    <div role="status" aria-label="読み込み中" className="relative isolate h-dvh w-full overflow-hidden">
        <AppBackground variant="TwoToneSplit" />

        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 lg:left-[25%]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
                src="/shell/loading-spinner.svg"
                alt=""
                aria-hidden
                className="size-[clamp(10rem,19.58vw,23.5rem)] animate-spin motion-reduce:animate-none"
            />
        </div>

        <span className="sr-only">読み込み中…</span>
    </div>
);

export default ProjectPageLoading;
