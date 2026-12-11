/**
 * What the browser keeps for one record's mini tools (localStorage `grinote:mini-tools:{recordId}`):
 * where the windows are, whether they are open / minimized, the calculator display and the mini
 * timer. Every task starts clean and projects are independent (the key holds the record id).
 * The counter and the usage figures are NOT here: they live in the database.
 */

import { asCalcState, initialCalcState, type CalcState } from "./calculator";
import { asTimerState, defaultTimerState, type MiniTimerState } from "./timer-state";

export type WindowMode = "closed" | "open" | "minimized";

export interface Point { x: number; y: number }

export interface ToolWindow {
    mode: WindowMode;
    /** top-left of the window (null = the default place) */
    pos: Point | null;
    /** top-left of the minimized bubble (null = the default place) */
    bubble: Point | null;
}

export interface StoredMiniTools {
    calculator: ToolWindow & { calc: CalcState };
    timer: ToolWindow & { timer: MiniTimerState };
}

const closedWindow = (): ToolWindow => ( { mode: "closed", pos: null, bubble: null } );

export const emptyStored = (): StoredMiniTools => ( {
    calculator: { ...closedWindow(), calc: initialCalcState() },
    timer: { ...closedWindow(), timer: defaultTimerState() },
} );

const isRecord = ( v: unknown ): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray( v );

const asPoint = ( v: unknown ): Point | null =>
    isRecord( v ) && typeof v.x === "number" && typeof v.y === "number" && Number.isFinite( v.x ) && Number.isFinite( v.y ) ? { x: v.x, y: v.y } : null;

function asWindow( raw: unknown ): ToolWindow {

    if( !isRecord( raw ) ) return closedWindow();

    return {
        mode: raw.mode === "open" || raw.mode === "minimized" ? raw.mode : "closed",
        pos: asPoint( raw.pos ),
        bubble: asPoint( raw.bubble ),
    };

}

/** Parse the stored JSON (anything unusable gives a clean state). */
export function parseStored( json: string | null ): StoredMiniTools {

    if( !json ) return emptyStored();

    try {

        const raw: unknown = JSON.parse( json );
        if( !isRecord( raw ) ) return emptyStored();

        const calc = isRecord( raw.calculator ) ? raw.calculator : {};
        const timer = isRecord( raw.timer ) ? raw.timer : {};

        return {
            calculator: { ...asWindow( calc ), calc: asCalcState( calc.calc ) },
            timer: { ...asWindow( timer ), timer: asTimerState( timer.timer ) },
        };

    } catch {

        return emptyStored();

    }

}

/** Keep a window fully inside the viewport (`size` = the window's width / height). */
export function clampPoint( p: Point, size: { width: number; height: number }, viewport: { width: number; height: number } ): Point {

    const maxX = Math.max( 0, viewport.width - size.width );
    const maxY = Math.max( 0, viewport.height - size.height );

    return { x: Math.min( maxX, Math.max( 0, p.x ) ), y: Math.min( maxY, Math.max( 0, p.y ) ) };

}
