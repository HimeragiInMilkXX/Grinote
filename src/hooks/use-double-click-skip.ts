"use client"

import { useEffect, useRef } from "react";

/** Two clicks closer together than this (ms) skip the running animation. */
export const DOUBLE_CLICK_SKIP_MS = 500;

/**
 * While `active`, two quick clicks (or taps) anywhere on the page call `onSkip`; Escape does too.
 * The second click is swallowed (pointer and click phase) so it can't press whatever is underneath.
 */
export function useDoubleClickSkip( active: boolean, onSkip: () => void ) {

    const skipRef = useRef( onSkip );
    useEffect( () => { skipRef.current = onSkip; } );

    useEffect( () => {

        if( !active ) return;

        let last = 0;
        let swallowUntil = 0;

        const onPointerDown = ( event: PointerEvent ) => {

            if( event.button !== 0 ) return;

            const now = performance.now();

            if( now - last > DOUBLE_CLICK_SKIP_MS ) { last = now; return; }

            last = 0;
            swallowUntil = now + 400;
            event.preventDefault();
            event.stopPropagation();
            skipRef.current();

        };

        const onClick = ( event: MouseEvent ) => {

            if( performance.now() > swallowUntil ) return;
            event.preventDefault();
            event.stopPropagation();

        };

        const onKeyDown = ( event: KeyboardEvent ) => { if( event.key === "Escape" ) skipRef.current(); };

        window.addEventListener( "pointerdown", onPointerDown, true );
        window.addEventListener( "click", onClick, true );
        window.addEventListener( "keydown", onKeyDown );

        return () => {
            window.removeEventListener( "pointerdown", onPointerDown, true );
            window.removeEventListener( "click", onClick, true );
            window.removeEventListener( "keydown", onKeyDown );
        };

    }, [ active ] );

}
