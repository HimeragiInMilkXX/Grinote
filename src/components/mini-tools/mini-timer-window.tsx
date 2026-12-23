"use client";

import { NO_AUTOFILL } from "@/lib/no-autofill";
import { Z_TIMER } from "@/lib/mini-tools/config";
import { formatClockHms } from "@/lib/mini-tools/format";
import type { MiniTimerMode } from "@/lib/mini-tools/timer-state";
import { cn } from "@/lib/utils";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import FloatingWindow from "./floating-window";
import { useMiniTimerClock, useMiniTools } from "./mini-tools-context";

const WIDTH = 288;

const PRESETS = [ { label: "1分", ms: 60_000 }, { label: "3分", ms: 180_000 }, { label: "5分", ms: 300_000 }, { label: "10分", ms: 600_000 }, { label: "25分", ms: 1_500_000 } ];

const defaultPos = ( viewport: { width: number; height: number }, size: { width: number; height: number } ) =>
    ( { x: viewport.width - size.width - 24 - 288 - 16, y: Math.min( 96, Math.max( 0, viewport.height - size.height - 24 ) ) } );

/** h : m : s fields of the countdown (only while the timer is idle). */
function SetTime( { ms, onChange }: { ms: number; onChange: ( ms: number ) => void } ) {

    const total = Math.round( ms / 1000 );
    const parts = { h: Math.floor( total / 3600 ), m: Math.floor( ( total % 3600 ) / 60 ), s: total % 60 };

    const change = ( key: "h" | "m" | "s", raw: string, max: number ) => {
        const n = Math.min( max, Math.max( 0, Math.trunc( Number( raw ) || 0 ) ) );
        const next = { ...parts, [ key ]: n };
        onChange( ( next.h * 3600 + next.m * 60 + next.s ) * 1000 );
    };

    const field = ( key: "h" | "m" | "s", label: string, max: number ) => (
        <label className="flex flex-1 flex-col items-center gap-0.5 text-[11px] text-white/55">
            <input
                type="number"
                inputMode="numeric"
                min={0}
                max={max}
                value={parts[ key ]}
                aria-label={label}
                {...NO_AUTOFILL}
                className="h-8 w-full rounded-md border-0 bg-deep text-center text-sm font-bold text-white tabular-nums outline-none [appearance:textfield] focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-inner-spin-button]:appearance-none"
                onFocus={ e => e.currentTarget.select() }
                onChange={ e => change( key, e.target.value, max ) }
            />
            {label}
        </label>
    );

    return (
        <div className="flex items-start gap-1.5">
            {field( "h", "時間", 99 )}
            {field( "m", "分", 59 )}
            {field( "s", "秒", 59 )}
        </div>
    );

}

export default function MiniTimerWindow( { attention }: { attention: number } ) {

    const mini = useMiniTools();
    const clock = useMiniTimerClock();
    const { timer, windows } = mini;

    const idle = timer.status === "idle";
    const showSetter = idle && timer.mode === "down";

    const statusText = timer.status === "running" ? "計測中"
        : timer.status === "paused" ? "一時停止中"
        : timer.status === "finished" ? "終了しました！"
        : timer.mode === "down" ? "時間を決めて開始" : "開始するとカウントアップ";

    return (
        <FloatingWindow
            title="タイマー"
            icon={<Timer/>}
            closeLabel="閉じる（タイマーはリセットされます）"
            width={WIDTH}
            z={Z_TIMER}
            pos={windows.timer.pos}
            defaultPos={defaultPos}
            onMove={ p => mini.moveWindow( "timer", p ) }
            onMinimize={ () => mini.minimizeTool( "timer" ) }
            onClose={ () => mini.closeTool( "timer" ) }
            attention={attention}
            alerting={timer.alerting}
            onPointerDown={ mini.acknowledgeTimerAlert }
        >
            <div className="flex flex-col gap-2.5 p-3">

                <div role="tablist" aria-label="タイマーの種類" className="flex gap-1 rounded-lg bg-deep p-[3px]">
                    { ( [ [ "up", "カウントアップ" ], [ "down", "カウントダウン" ] ] as const ).map( ( [ value, label ] ) => (
                        <button
                            key={value}
                            type="button"
                            role="tab"
                            aria-selected={timer.mode === value}
                            disabled={!idle}
                            onClick={ () => mini.timerChange( { mode: value as MiniTimerMode } ) }
                            className={cn( "flex-1 cursor-pointer rounded-md py-1.5 text-[11px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed", timer.mode === value ? "bg-panel font-semibold text-white" : "font-normal text-white/55 hover:text-white/80" )}
                        >{label}</button>
                    ) ) }
                </div>

                <div className={cn( "flex flex-col items-center gap-1 rounded-lg py-3", timer.status === "finished" ? "bg-[#503a16] text-warning" : "bg-deep text-white" )}>
                    <span className={cn( "text-[11px] font-medium", timer.status === "finished" ? "text-warning" : "text-white/55" )}>{statusText}</span>
                    <span className={cn( "text-[34px] leading-tight font-bold tabular-nums", timer.status === "paused" && "opacity-50" )} suppressHydrationWarning aria-live="off">
                        {formatClockHms( clock )}
                    </span>
                </div>

                { showSetter && (
                    <>
                        <SetTime ms={timer.setMs} onChange={ ms => mini.timerChange( { setMs: ms } ) }/>
                        <div className="flex gap-1">
                            { PRESETS.map( p => (
                                <button key={p.label} type="button" onClick={ () => mini.timerChange( { setMs: p.ms } ) }
                                    className={cn( "flex-1 cursor-pointer rounded-md py-1 text-[11px] font-medium text-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50", timer.setMs === p.ms ? "bg-teal" : "bg-panel hover:bg-panel/80" )}>{p.label}</button>
                            ) ) }
                        </div>
                    </>
                ) }

                <div className="flex gap-2">
                    { timer.status === "running"
                        ? <button type="button" onClick={mini.timerPause} className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-panel py-[9px] text-[13px] font-bold text-white outline-none hover:bg-panel/80 focus-visible:ring-3 focus-visible:ring-ring/50"><Pause className="size-3.5"/>一時停止</button>
                        : <button type="button" onClick={mini.timerStart} disabled={ timer.status === "finished" || ( timer.mode === "down" && timer.setMs <= 0 ) } className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-teal py-[9px] text-[13px] font-bold text-white outline-none hover:bg-teal/85 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"><Play className="size-3.5"/>{ timer.status === "paused" ? "再開" : "開始" }</button> }
                    <button type="button" onClick={mini.timerReset} disabled={idle} className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/14 bg-deep px-3 py-[9px] text-xs font-medium text-white/85 outline-none hover:bg-deep/70 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"><RotateCcw className="size-3.5"/>リセット</button>
                </div>

            </div>
        </FloatingWindow>
    );

}
