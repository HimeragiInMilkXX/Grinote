"use client";

import { Button } from "@/components/ui/button";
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
    { label: "=", action: { type: "equals" }, kind: "eq", className: "row-span-2 h-auto", aria: "計算する" },
    { label: "0", action: { type: "digit", digit: "0" }, kind: "num", className: "col-span-2" },
    { label: ".", action: { type: "dot" }, kind: "num", aria: "小数点" },
];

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
    const size = calc.display.length > 14 ? "text-xl" : calc.display.length > 10 ? "text-2xl" : "text-3xl";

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

                <div className="flex flex-col items-end rounded-lg bg-muted/50 px-3 py-2" aria-live="polite">
                    <span className="h-4 text-xs text-muted-foreground tabular-nums">{line}</span>
                    <span className={cn( "w-full overflow-hidden text-right font-mono font-medium tabular-nums", size, calc.error && "text-destructive" )} aria-label={`表示 ${calc.display}`}>
                        {calc.display === ERROR_TEXT ? ERROR_TEXT : calc.display}
                    </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                    { KEYS.map( k => {
                        // the operator waiting for its second number is highlighted
                        const active = k.action.type === "op" && calc.op === k.action.op && calc.fresh;
                        return (
                            <Button
                                key={k.label}
                                type="button"
                                size="lg"
                                variant={ k.kind === "eq" ? "default" : k.kind === "op" ? ( active ? "default" : "secondary" ) : k.kind === "fn" ? "outline" : "outline" }
                                aria-label={k.aria}
                                className={cn( "h-11 text-base", k.className )}
                                onClick={ () => dispatchCalc( k.action ) }
                            >
                                { k.label === "⌫" ? <Delete/> : k.label }
                            </Button>
                        );
                    } ) }
                </div>

                <p className="text-center text-[11px] text-muted-foreground">キーボードでも入力できます（Enterで＝、Escでクリア）</p>

            </div>
        </FloatingWindow>
    );

}
