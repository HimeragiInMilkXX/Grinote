"use client";

import { Button } from "@/components/ui/button";
import type { Point } from "@/lib/mini-tools/stored";
import { cn } from "@/lib/utils";
import { Minus, X } from "lucide-react";
import { motion, useAnimationControls, useDragControls } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { useFloatingPosition } from "./use-floating-position";

interface Props {
    title: string;
    icon: ReactNode;
    /** tooltip of the close button */
    closeLabel?: string;
    width: number;
    z: number;
    /** saved position (null = `defaultPos`) */
    pos: Point | null;
    defaultPos: ( viewport: { width: number; height: number }, size: { width: number; height: number } ) => Point;
    onMove: ( pos: Point ) => void;
    onMinimize: () => void;
    onClose: () => void;
    /** the window's icon was clicked again: take attention */
    attention: number;
    /** a finished countdown nobody has looked at */
    alerting?: boolean;
    onPointerDown?: () => void;
    children: ReactNode;
}

/**
 * A draggable window (drag by the title bar) that stays inside the viewport. It is positioned by
 * motion values (`x`, `y` from the top-left of the viewport, see `useFloatingPosition`).
 */
export default function FloatingWindow( { title, icon, closeLabel = "閉じる", width, z, pos, defaultPos, onMove, onMinimize, onClose, attention, alerting, onPointerDown, children }: Props ) {

    const dragControls = useDragControls();
    const pulse = useAnimationControls();
    const { ref: rootRef, x, y, clampDrag, commit } = useFloatingPosition<HTMLDivElement>( { pos, defaultPos, estimate: { width, height: 340 }, onMove } );

    // an icon click on an open window: a small pulse and focus
    const firstAttention = useRef( attention );
    useEffect( () => {
        if( attention === firstAttention.current ) return;
        void pulse.start( { scale: [ 1, 1.04, 1 ], transition: { duration: 0.3 } } );
        rootRef.current?.focus();
    }, [ attention, pulse ] );

    return (
        <motion.div
            ref={rootRef}
            role="dialog"
            aria-label={title}
            tabIndex={-1}
            drag
            dragControls={dragControls}
            dragListener={false}
            dragMomentum={false}
            dragElastic={0}
            animate={pulse}
            onPointerDownCapture={onPointerDown}
            onDrag={clampDrag}
            onDragEnd={commit}
            style={{ x, y, width, zIndex: z }}
            className={cn(
                "pointer-events-auto absolute left-0 top-0 flex flex-col overflow-hidden rounded-xl border bg-background text-foreground shadow-2xl outline-none",
                alerting && "ring-2 ring-amber-400 animate-mini-tools-flash"
            )}
        >

            <div
                className="flex cursor-grab touch-none select-none items-center gap-2 border-b bg-muted/60 px-3 py-1.5 active:cursor-grabbing"
                onPointerDown={ e => dragControls.start( e ) }
            >
                <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
                <span className="flex-1 text-sm font-medium">{title}</span>
                <Button variant="ghost" size="icon-xs" aria-label="最小化" title="最小化" onPointerDown={ e => e.stopPropagation() } onClick={onMinimize}><Minus/></Button>
                <Button variant="ghost" size="icon-xs" aria-label={closeLabel} title={closeLabel} onPointerDown={ e => e.stopPropagation() } onClick={onClose}><X/></Button>
            </div>

            {children}

        </motion.div>
    );

}
