import Link from "next/link";
import AppBackground, { type Watermark } from "../layout/app-background";
import { cn } from "@/lib/utils";
import AuthMenu from "./auth-menu";

/** Watermark words per screen, as drawn in the Figma auth frames (centres in % of the 1920×1080 artwork). */
const WATERMARKS = {
    login: [
        { text: "CONSTANT", left: "20.2%", top: "51.6%" },
        { text: "PROGRESS", left: "34.5%", top: "48.6%" },
        { text: "GRINOTE GRINOTE", left: "46.9%", top: "59.2%" },
    ],
    signup: [
        { text: "FIRST STEP", left: "20.2%", top: "51.6%" },
        { text: "ACCOMPLISH", left: "34.5%", top: "48.7%" },
        { text: "GRINOTE GRINOTE", left: "46.9%", top: "59.2%" },
    ],
    plain: [
        { text: "GRINOTE GRINOTE", left: "20.2%", top: "51.5%" },
    ],
} satisfies Record<string, readonly Watermark[]>;

type AuthPageProps = {
    title: string;
    description?: React.ReactNode;
    children: React.ReactNode;
    /** Links and the "other methods" row under the form. */
    footer?: React.ReactNode;
    /** Background words: login / signup have their own, the rest share one. */
    watermarks?: keyof typeof WATERMARKS;
    /** `lg`: 64px title of the forms. `md`: 48px title of the verify / error screens. */
    titleSize?: "lg" | "md";
    /** The error screen is wider than the forms (Figma 740 vs 582 at 1920). */
    wide?: boolean;
};

/**
 * Frame of every auth / gate screen (Figma `Page / Auth / …`): plum diagonal background with watermark,
 * flame logo (→ site top), hamburger drawer, and a right-aligned column. Below 64rem the column is centred.
 */
export function AuthPage( { title, description, children, footer, watermarks = "plain", titleSize = "lg", wide }: AuthPageProps ) {

    return (

        <div className="relative isolate min-h-screen overflow-hidden">

            <AppBackground watermarks={WATERMARKS[ watermarks ]}/>

            <Link href="/" aria-label="Grinote サイトトップ" className="absolute left-[clamp(1rem,4.22vw,5rem)] top-[clamp(1rem,5.93vh,4rem)] z-20 w-[clamp(2.25rem,3.125vw,3.75rem)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="block w-full"/>
            </Link>

            <AuthMenu/>

            <main className="relative flex min-h-screen items-center justify-center px-5 py-24 lg:justify-end lg:pr-[clamp(2.5rem,4vw,4.8rem)]">

                <div className={cn( "flex w-full flex-col items-end gap-[clamp(1.5rem,2vw,2.4rem)] text-right", wide ? "max-w-[clamp(22rem,38.5vw,46rem)]" : "max-w-[clamp(20rem,30.3vw,36.4rem)]" )}>

                    <header className="flex flex-col items-end gap-[clamp(0.5rem,0.9vw,1.1rem)]">
                        <h1 className={cn( "leading-tight text-white", titleSize === "lg" ? "text-[clamp(2.25rem,3.33vw,4rem)] font-black" : "text-[clamp(1.75rem,2.5vw,3rem)] font-bold" )}> {title} </h1>
                        { description && <p className={cn( "text-balance text-white [word-break:auto-phrase]", titleSize === "lg" ? "text-[clamp(1rem,1.25vw,1.5rem)]" : "text-[clamp(0.9rem,1.04vw,1.25rem)]" )}> {description} </p> }
                    </header>

                    {children}

                    { footer && <div className="flex w-full flex-col items-end gap-[clamp(0.75rem,1.1vw,1.3rem)]"> {footer} </div> }

                </div>

            </main>

        </div>

    );

}

/** Message under a field group: teal for success / info, red for a failure. Plain text, no box. */
export function AuthNotice( { tone = "info", children, className }: { tone?: "info" | "error"; children: React.ReactNode; className?: string } ) {

    return (
        <p role={tone === "error" ? "alert" : "status"} className={cn( "w-full text-right text-[clamp(0.8125rem,0.78vw,0.9375rem)] font-semibold", tone === "error" ? "text-destructive" : "text-primary", className )}>
            {children}
        </p>
    );

}

/** Small teal underlined link (Figma `Link / …`). */
export function AuthLink( { href, children }: { href: string; children: React.ReactNode } ) {

    return (
        <Link href={href} className="text-[clamp(0.75rem,0.625vw,0.875rem)] font-medium text-primary underline underline-offset-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            {children}
        </Link>
    );

}
