import AppMenuMount from "@/components/navigation/app-menu-mount";
import GoalNoticeWatcher from "@/components/timer/goal-notice-watcher";
import { cn } from "@/lib/utils";
import AppBackground from "./app-background";

/**
 * Frame of the global pages (`/dashboard`, `/calendar`, `/account`; Figma `Screens / Global`): the diagonal plum
 * background, the 1920-based side padding (81px) and the top-right hamburger menu.
 */
export default function GlobalShell( { side = "right", className, children }: { side?: "left" | "right"; className?: string; children: React.ReactNode } ) {

    return (
        <main className={cn( "relative isolate flex min-h-dvh flex-col px-[clamp(1rem,4.2vw,5rem)] pt-[clamp(1.25rem,5.6vh,4rem)] pb-[clamp(1rem,3vh,2rem)]", className )}>
            <AppBackground variant="Shape" shapeSide={side}/>
            {children}
            <AppMenuMount/>
            <GoalNoticeWatcher/>
        </main>
    );

}

/** Page title of the global pages (Figma 64px semibold). */
export function GlobalTitle( { className, children }: { className?: string; children: React.ReactNode } ) {

    return <h1 className={cn( "pr-16 text-[clamp(2rem,3.33vw,4rem)] leading-normal font-semibold text-white", className )}> {children} </h1>;

}
