"use client";

import { Z_CALCULATOR, Z_TIMER } from "@/lib/mini-tools/config";
import type { Point } from "@/lib/mini-tools/stored";
import { displayMsAt } from "@/lib/mini-tools/timer-state";
import { formatClockHms } from "@/lib/mini-tools/format";
import { Calculator, Timer } from "lucide-react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import CalculatorWindow from "./calculator-window";
import FloatingBubble from "./floating-bubble";
import { useMiniTimerClock, useMiniTools } from "./mini-tools-context";
import MiniTimerWindow from "./mini-timer-window";

const MARKS = [ "inert", "aria-hidden", "data-base-ui-inert", "data-floating-ui-inert" ];

const BUBBLE = 62;

/** Bubbles rest at the bottom left (Figma `MiniTools / FloatingBubbles`): the calculator's first, the timer's to its right. */
const bubbleDefault = ( slot: number ) => ( viewport: { width: number; height: number } ): Point =>
    ( { x: viewport.width * 0.1 + 48 + slot * ( BUBBLE + 14 ), y: viewport.height * 0.8333 + 56 } );

/**
 * The floating windows and bubbles, in a portal on <body> so they sit above everything (dialogs,
 * the assistant drawer, toasts): the calculator at z 1000, the timer at z 1001.
 *
 * While a modal dialog is open, base-ui marks the other body children `inert` / `aria-hidden`, which
 * would make the windows unclickable and (because they are "known" elements) would not be ignored by
 * the dialog's outside-click check either. A MutationObserver takes those marks off the layer, so
 * the windows work over a dialog, and clicks on them don't close it (the dialog treats an unmarked
 * element as a third-party overlay).
 */
export default function MiniToolsLayer() {

    const root = useRef<HTMLDivElement>( null );
    const mini = useMiniTools();
    const clock = useMiniTimerClock();

    useEffect( () => {

        const el = root.current;
        if( !el ) return;

        const strip = () => { for( const name of MARKS ) if( el.hasAttribute( name ) ) el.removeAttribute( name ); };

        strip();

        const observer = new MutationObserver( strip );
        observer.observe( el, { attributes: true, attributeFilter: MARKS } );

        return () => observer.disconnect();

    }, [] );

    const { windows, attention } = mini;
    const timer = windows.timer.timer;
    const alerting = timer.alerting && timer.status === "finished";

    const timerText = timer.status === "idle" ? undefined : formatClockHms( timer.status === "running" ? clock : displayMsAt( timer, Date.now() ) ).replace( /^00:/, "" );
    const calcText = mini.calc.display.length > 8 ? Number( mini.calc.display ).toPrecision( 4 ) : mini.calc.display;

    return createPortal(
        <div ref={root} className="pointer-events-none fixed inset-0" style={{ zIndex: Z_CALCULATOR }} data-mini-tools-layer>

            { windows.calculator.mode === "open" && <CalculatorWindow/> }
            { windows.calculator.mode === "minimized" && (
                <FloatingBubble
                    label="電卓"
                    icon={<Calculator/>}
                    text={ mini.calc.error ? undefined : calcText }
                    z={Z_CALCULATOR}
                    pos={windows.calculator.bubble}
                    defaultPos={bubbleDefault( 0 )}
                    onMove={ p => mini.moveBubble( "calculator", p ) }
                    onOpen={ () => mini.openTool( "calculator" ) }
                />
            ) }

            { windows.timer.mode === "open" && <MiniTimerWindow attention={attention.timer}/> }
            { windows.timer.mode === "minimized" && (
                <FloatingBubble
                    label="タイマー"
                    icon={<Timer/>}
                    text={timerText}
                    z={Z_TIMER}
                    pos={windows.timer.bubble}
                    defaultPos={bubbleDefault( 1 )}
                    onMove={ p => mini.moveBubble( "timer", p ) }
                    onOpen={ () => mini.openTool( "timer" ) }
                    alerting={alerting}
                />
            ) }

        </div>,
        document.body
    );

}
