"use client";

import { ERROR_TEXT, keyToAction, OP_SYMBOLS, pendingLine, type CalcAction } from "@/lib/mini-tools/calculator";
import { Z_CALCULATOR } from "@/lib/mini-tools/config";
import { cn } from "@/lib/utils";
import { Calculator, Delete } from "lucide-react";
import { useEffect, useRef } from "react";
import FloatingWindow from "./floating-window";
import { useMiniTools } from "./mini-tools-context";

const WIDTH = 272;

const KEYS: { label: string; action: CalcAction; kind: "num" | "op" | "fn" | "eq"; className?: string; aria?: string }[] = [
    { label: "C", action: { type: "clear" }, kind: "fn", aria: "クリア" },
    { label: "⌫", action: { type: "backspace" }, kind: "fn", aria: "1文字消す" },
    { label: OP_SYMBOLS[ "/" ], action: { type: "op", op: "/" }, kind: "op", aria: "割る" },
    { label: OP_SYMBOLS[ "*" ], action: { type: "op", op: "*" }, kind: "op", aria: "掛ける" },
    ...[ "7", "8", "9" ].map( d => ( { label: d, action: { type: "digit", digit: d } as CalcAction, kind: "num" as const } ) ),
    { label: OP_SYMBOLS[ "-" ], action: { type: "op", op: "-" }, kind: "op", aria: "引く" },
    ...[ "4", "5", "6" ].map( d => ( { label: d, action: { type: "digit", digit: d } as CalcAction, kind: "num" as const } ) ),
    { label: OP_SYMBOLS[ "+" ], action: { type: "op", op: "+" }, kind: "op", aria: "足す" },
    ...[ "1", "2", "3" ].map( d => ( { label: d, action: { type: "digit", digit: d } as CalcAction, kind: "num" as const } ) ),
    { label: "=", action: { type: "equals" }, kind: "eq", aria: "計算する" },
    { label: "0", action: { type: "digit", digit: "0" }, kind: "num" },
    { label: ".", action: { type: "dot" }, kind: "num", aria: "小数点" },
    { label: "+/−", action: { type: "negate" }, kind: "fn", aria: "プラスとマイナスを切り替える" },
];

const KEY_STYLE = {
    fn: "bg-panel text-white hover:bg-panel/80",
    op: "bg-selected text-white hover:bg-selected/70",
    num: "bg-deep text-white hover:bg-deep/70",
    eq: "bg-teal font-bold text-white hover:bg-teal/85",
} as const;

function Key( { k, active, onPress }: { k: typeof KEYS[ number ]; active?: boolean; onPress: ( action: CalcAction ) => void } ) {

    // ± is a function key drawn like an operator; the operator waiting for its second number is highlighted
    const style = k.action.type === "negate" ? KEY_STYLE.op : KEY_STYLE[ k.kind ];

    return (
        <button
            type="button"
            aria-label={k.aria}
            onClick={ () => onPress( k.action ) }
            className={cn( "flex h-10 cursor-pointer items-center justify-center rounded-lg text-[15px] font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50", style, active && "bg-teal text-white" )}
        >
            { k.label === "⌫" ? <Delete className="size-4"/> : k.label }
        </button>
    );

}

const defaultPos = ( viewport: { width: number; height: number }, size: { width: number; height: number } ) =>
    ( { x: viewport.width - size.width - 24, y: Math.min( 96, Math.max( 0, viewport.height - size.height - 24 ) ) } );

export default function CalculatorWindow() {

    const mini = useMiniTools();
    const { calc, dispatchCalc, windows } = mini;
    const body = useRef<HTMLDivElement>( null );

    // typing works as soon as it opens
    useEffect( () => { body.current?.focus( { preventScroll: true } ); }, [] );

    const onKeyDown = ( e: React.KeyboardEvent ) => {

        if( e.ctrlKey || e.metaKey || e.altKey ) return;

        const action = keyToAction( e.key );
        if( !action ) return;

        e.preventDefault();
        dispatchCalc( action );

    };

    const line = pendingLine( calc );
    const size = calc.display.length > 14 ? "text-lg" : calc.display.length > 10 ? "text-2xl" : "text-[28px] leading-tight";

    return (
        <FloatingWindow
            title="電卓"
            icon={<Calculator/>}
            width={WIDTH}
            z={Z_CALCULATOR}
            pos={windows.calculator.pos}
            defaultPos={defaultPos}
            onMove={ p => mini.moveWindow( "calculator", p ) }
            onMinimize={ () => mini.minimizeTool( "calculator" ) }
            onClose={ () => mini.closeTool( "calculator" ) }
            attention={mini.attention.calculator}
        >
            <div ref={body} tabIndex={-1} onKeyDown={onKeyDown} className="flex flex-col gap-3 p-3 outline-none">

                <div className="flex flex-col items-end gap-0.5 rounded-lg bg-deep px-3 py-2.5" aria-live="polite">
                    <span className="h-[15px] text-xs leading-none text-white/55 tabular-nums">{line}</span>
                    <span className={cn( "w-full overflow-hidden text-right font-bold text-white tabular-nums", size, calc.error && "text-destructive" )} aria-label={`表示 ${calc.display}`}>
                        {calc.display === ERROR_TEXT ? ERROR_TEXT : calc.display}
                    </span>
                </div>

                <div className="flex flex-col gap-1.5">
                    <div className="grid grid-cols-4 gap-1.5">{ KEYS.slice( 0, 16 ).map( k => <Key key={k.label} k={k} active={ k.action.type === "op" && calc.op === k.action.op && calc.fresh } onPress={dispatchCalc}/> ) }</div>
                    <div className="grid grid-cols-3 gap-1.5">{ KEYS.slice( 16 ).map( k => <Key key={k.label} k={k} onPress={dispatchCalc}/> ) }</div>
                </div>

                <p className="text-[10px] leading-snug text-white/55">キーボードでも入力できます（Enterで＝、Escでクリア）</p>

            </div>
        </FloatingWindow>
    );

}
