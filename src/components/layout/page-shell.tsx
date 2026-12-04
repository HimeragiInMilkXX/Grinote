import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

const SIZES = {
    sm: "max-w-2xl",
    md: "max-w-3xl",
    lg: "max-w-5xl",
    xl: "max-w-7xl",
    full: "max-w-none",
} as const;

type Props = {
    children: ReactNode;
    /** Max width of the content column. */
    size?: keyof typeof SIZES;
    className?: string;
    /** Classes for the scroll container (the full-height outer box). */
    outerClassName?: string;
};

/**
 * Scrollable page area inside the project shell.
 * Leaves room for the floating navigation on the left (`--nav-gutter`), centres short pages
 * and top-aligns tall ones (`justify-center-safe`), so content never ends up above the viewport.
 */
const PageShell = ( { children, size = "lg", className, outerClassName }: Props ) => (
    <div className={cn( "h-dvh w-full overflow-y-auto pl-(--nav-gutter) pr-4 sm:pr-6", outerClassName )}>
        <div className={cn( "mx-auto flex min-h-full w-full flex-col justify-center-safe gap-4 py-8 *:shrink-0", SIZES[size], className )}>
            {children}
        </div>
    </div>
);

export default PageShell;
