"use client";

import { clampPoint, type Point } from "@/lib/mini-tools/stored";
import { useMotionValue } from "motion/react";
import { useEffect, useRef, useState, type RefObject } from "react";

type Size = { width: number; height: number };

interface Options {
    /** saved position (null = `defaultPos`) */
    pos: Point | null;
    defaultPos: ( viewport: Size, size: Size ) => Point;
    /** the size to place by before the element is measured */
    estimate: Size;
    onMove: ( pos: Point ) => void;
}

const viewport = (): Size => typeof window === "undefined" ? { width: 1280, height: 800 } : { width: window.innerWidth, height: window.innerHeight };

/**
 * Position of a floating element (window or bubble) as motion values `x`, `y` (px from the top-left
 * of the viewport; the element sits at left 0 / top 0). It starts at its real place (no hidden
 * first frame, so motion never measures a fake origin), is kept inside the viewport when the
 * viewport or the element changes size, and `clampDrag` keeps it inside while it is dragged.
 */
export function useFloatingPosition<T extends HTMLElement>( { pos, defaultPos, estimate, onMove }: Options ) {

    const ref = useRef<T>( null ) as RefObject<T>;

    const [ initial ] = useState<Point>( () => clampPoint( pos ?? defaultPos( viewport(), estimate ), estimate, viewport() ) );
    const x = useMotionValue( initial.x );
    const y = useMotionValue( initial.y );

    const onMoveRef = useRef( onMove );
    useEffect( () => { onMoveRef.current = onMove; }, [ onMove ] );

    useEffect( () => {

        const size = (): Size => ( { width: ref.current?.offsetWidth || estimate.width, height: ref.current?.offsetHeight || estimate.height } );

        const reclamp = () => {

            const next = clampPoint( { x: x.get(), y: y.get() }, size(), viewport() );
            if( next.x === x.get() && next.y === y.get() ) return;

            x.set( next.x );
            y.set( next.y );
            onMoveRef.current( next );

        };

        reclamp();

        window.addEventListener( "resize", reclamp );
        const observer = typeof ResizeObserver !== "undefined" && ref.current ? new ResizeObserver( reclamp ) : null;
        if( observer && ref.current ) observer.observe( ref.current );

        return () => { window.removeEventListener( "resize", reclamp ); observer?.disconnect(); };

        // x / y are stable motion values
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [] );

    /** `onDrag`: put the element back inside the viewport (motion sets x / y first, this overrides it). */
    const clampDrag = () => {

        const size: Size = { width: ref.current?.offsetWidth || estimate.width, height: ref.current?.offsetHeight || estimate.height };
        const next = clampPoint( { x: x.get(), y: y.get() }, size, viewport() );

        if( next.x !== x.get() ) x.set( next.x );
        if( next.y !== y.get() ) y.set( next.y );

    };

    return { ref, x, y, clampDrag, commit: () => onMoveRef.current( { x: x.get(), y: y.get() } ) };

}
