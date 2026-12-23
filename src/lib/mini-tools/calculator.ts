/**
 * The mini calculator (MVP 8.9): a pure reducer, so it is unit-tested and its state can be kept in
 * localStorage. It chains left to right like a phone calculator (1 + 2 × 3 = 9), rounds to 12
 * significant digits and shows 「エラー」 on a division by zero.
 */

export type CalcOp = "+" | "-" | "*" | "/";

export type CalcAction =
    | { type: "digit"; digit: string }
    | { type: "dot" }
    | { type: "op"; op: CalcOp }
    | { type: "equals" }
    | { type: "clear" }
    | { type: "backspace" }
    /** ± : flips the sign of the number on the display */
    | { type: "negate" };

export interface CalcState {
    /** what the display shows (an entry in progress, a result, or ERROR_TEXT) */
    display: string;
    /** the left side of the pending operation */
    acc: number | null;
    op: CalcOp | null;
    /** the next digit starts a new entry (after an operator or a result) */
    fresh: boolean;
    error: boolean;
    /** counts every `=` that evaluated something (the window turns it into the usage figure) */
    evalCount: number;
}

export const ERROR_TEXT = "エラー";
export const MAX_DIGITS = 12;

export const OP_SYMBOLS: Record<CalcOp, string> = { "+": "+", "-": "−", "*": "×", "/": "÷" };

export const initialCalcState = (): CalcState => ( { display: "0", acc: null, op: null, fresh: false, error: false, evalCount: 0 } );

/** Round to 12 significant digits (0.1 + 0.2 → 0.3) and print without a trailing ".0". */
export function formatNumber( n: number ): string {

    const rounded = Number( n.toPrecision( MAX_DIGITS ) );
    if( Object.is( rounded, -0 ) ) return "0";

    return String( rounded );

}

function compute( a: number, op: CalcOp, b: number ): number | null {

    const r = op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : b === 0 ? NaN : a / b;

    return Number.isFinite( r ) ? r : null;

}

const toError = ( state: CalcState, evaluated: boolean ): CalcState => ( {
    display: ERROR_TEXT, acc: null, op: null, fresh: true, error: true, evalCount: state.evalCount + ( evaluated ? 1 : 0 ),
} );

const digitCount = ( s: string ) => s.replace( /[^0-9]/g, "" ).length;

export function calcReducer( state: CalcState, action: CalcAction ): CalcState {

    switch( action.type ) {

        case "clear":
            return { ...initialCalcState(), evalCount: state.evalCount };

        case "digit": {

            if( !/^[0-9]$/.test( action.digit ) ) return state;

            if( state.fresh || state.error ) {
                // after an operator the pending operation stays; after a result or an error it starts over
                return { ...state, display: action.digit, fresh: false, error: false, ...( state.op === null ? { acc: null } : {} ) };
            }

            if( state.display === "0" ) return { ...state, display: action.digit };
            if( state.display === "-0" ) return { ...state, display: `-${action.digit}` };
            if( digitCount( state.display ) >= MAX_DIGITS ) return state;

            return { ...state, display: state.display + action.digit };

        }

        case "dot": {

            if( state.fresh || state.error ) return { ...state, display: "0.", fresh: false, error: false, ...( state.op === null ? { acc: null } : {} ) };
            if( state.display.includes( "." ) || digitCount( state.display ) >= MAX_DIGITS ) return state;

            return { ...state, display: state.display + "." };

        }

        case "backspace": {

            if( state.fresh || state.error ) return state;

            const next = state.display.slice( 0, -1 );

            return { ...state, display: next === "" || next === "-" ? "0" : next };

        }

        case "negate": {

            if( state.error ) return state;

            // right after an operator the second number starts as -0
            if( state.op !== null && state.fresh ) return { ...state, display: "-0", fresh: false };

            if( state.display === "0" ) return state;

            return { ...state, display: state.display.startsWith( "-" ) ? state.display.slice( 1 ) : `-${state.display}` };

        }

        case "op": {

            if( state.error ) return state;

            // an operator right after another one only swaps it
            if( state.op !== null && state.fresh ) return { ...state, op: action.op };

            const current = Number( state.display );

            // chain: 1 + 2 × → 3 ×
            if( state.op !== null && state.acc !== null ) {
                const r = compute( state.acc, state.op, current );
                if( r === null ) return toError( state, false );
                const rounded = Number( formatNumber( r ) );
                return { ...state, display: formatNumber( r ), acc: rounded, op: action.op, fresh: true };
            }

            return { ...state, acc: current, op: action.op, fresh: true };

        }

        case "equals": {

            if( state.error || state.op === null || state.acc === null ) return state;

            const r = compute( state.acc, state.op, Number( state.display ) );
            if( r === null ) return toError( state, true );

            return { display: formatNumber( r ), acc: null, op: null, fresh: true, error: false, evalCount: state.evalCount + 1 };

        }

    }

}

/** A keyboard key as a calculator action (null: not a calculator key). */
export function keyToAction( key: string ): CalcAction | null {

    if( /^[0-9]$/.test( key ) ) return { type: "digit", digit: key };

    switch( key ) {
        case ".": case ",": return { type: "dot" };
        case "+": return { type: "op", op: "+" };
        case "-": return { type: "op", op: "-" };
        case "*": case "x": case "X": return { type: "op", op: "*" };
        case "/": return { type: "op", op: "/" };
        case "Enter": case "=": return { type: "equals" };
        case "Escape": case "Delete": case "c": case "C": return { type: "clear" };
        case "Backspace": return { type: "backspace" };
        default: return null;
    }

}

/** The line above the display: "12 +" while an operation is pending. */
export const pendingLine = ( state: CalcState ) =>
    state.op !== null && state.acc !== null ? `${formatNumber( state.acc )} ${OP_SYMBOLS[ state.op ]}` : "";

/** Tolerant reader for a state kept in localStorage (the initial state when it doesn't fit). */
export function asCalcState( raw: unknown ): CalcState {

    if( typeof raw !== "object" || raw === null ) return initialCalcState();

    const r = raw as Record<string, unknown>;
    const display = typeof r.display === "string" && r.display.length <= 20 ? r.display : null;
    const error = r.error === true;
    const op = r.op === "+" || r.op === "-" || r.op === "*" || r.op === "/" ? r.op : null;
    const acc = typeof r.acc === "number" && Number.isFinite( r.acc ) ? r.acc : null;

    if( display === null || ( !error && !Number.isFinite( Number( display ) ) ) ) return initialCalcState();

    return {
        display,
        acc: op !== null && acc !== null ? acc : null,
        op: op !== null && acc !== null ? op : null,
        fresh: r.fresh === true,
        error,
        evalCount: typeof r.evalCount === "number" && Number.isFinite( r.evalCount ) ? Math.max( 0, Math.trunc( r.evalCount ) ) : 0,
    };

}
