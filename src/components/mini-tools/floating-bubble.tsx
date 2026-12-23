"use client";

import type { Point } from "@/lib/mini-tools/stored";
import { cn } from "@/lib/utils";
import { motion } from "motion/react";
import { useRef, type ReactNode } from "react";
import { useFloatingPosition } from "./use-floating-position";

interface Props {
    label: string;
    icon: ReactNode;
    /** live text next to the icon (the timer's clock) */
    text?: string;
    z: number;
    pos: Point | null;
    defaultPos: ( viewport: { width: number; height: number }, size: { width: number; height: number } ) => Point;
    onMove: ( pos: Point ) => void;
    onOpen: () => void;
    alerting?: boolean;
}

/** The minimized form of a window: a draggable round button. A tap (no drag) opens the window again. */
export default function FloatingBubble( { label, icon, text, z, pos, defaultPos, onMove, onOpen, alerting }: Props ) {

    const dragged = useRef( false );
    const { ref, x, y, clampDrag, commit } = useFloatingPosition<HTMLButtonElement>( { pos, defaultPos, estimate: { width: 62, height: 62 }, onMove } );

    return (
        <motion.button
            ref={ref}
            type="button"
            aria-label={`${label}を開く`}
            title={`${label}を開く`}
            drag
            dragMomentum={false}
            dragElastic={0}
            onDrag={clampDrag}
            onTapStart={ () => { dragged.current = false; } }
            onDragStart={ () => { dragged.current = true; } }
            onDragEnd={commit}
            onTap={ () => { if( !dragged.current ) onOpen(); } }
            whileTap={{ scale: 0.95 }}
            style={{ x, y, zIndex: z }}
            className={cn(
                "pointer-events-auto absolute left-0 top-0 flex size-[62px] cursor-grab touch-none select-none flex-col items-center justify-center gap-0.5 overflow-hidden rounded-full border-2 border-teal/90 bg-dark text-teal shadow-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing [&_svg]:size-[18px]",
                alerting && "border-warning ring-2 ring-warning animate-mini-tools-flash"
            )}
        >
            {icon}
            { text && <span className="max-w-[52px] truncate text-[10px] leading-none font-bold tabular-nums" suppressHydrationWarning>{text}</span> }
        </motion.button>
    );

}
