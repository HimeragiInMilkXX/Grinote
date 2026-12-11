"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Z_TIMER } from "@/lib/mini-tools/config";
import { formatClock } from "@/lib/mini-tools/format";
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
        <label className="flex flex-1 flex-col items-center gap-0.5 text-[11px] text-muted-foreground">
            <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={max}
                value={parts[ key ]}
                aria-label={label}
                className="h-9 text-center font-mono text-base tabular-nums"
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
            <div className="flex flex-col gap-3 p-3">

                <Tabs value={timer.mode} onValueChange={ v => mini.timerChange( { mode: v as MiniTimerMode } ) }>
                    <TabsList className="w-full">
                        <TabsTrigger value="up" disabled={!idle} className="flex-1">カウントアップ</TabsTrigger>
                        <TabsTrigger value="down" disabled={!idle} className="flex-1">カウントダウン</TabsTrigger>
                    </TabsList>
                </Tabs>

                <div className={cn( "flex flex-col items-center gap-1 rounded-lg bg-muted/50 py-3", timer.status === "finished" && "bg-amber-100 dark:bg-amber-950/40" )}>
                    <span className="text-xs text-muted-foreground">{statusText}</span>
                    <span className={cn( "font-mono text-4xl tabular-nums", timer.status === "paused" && "opacity-50" )} suppressHydrationWarning aria-live="off">
                        {formatClock( clock )}
                    </span>
                </div>

                { showSetter && (
                    <>
                        <SetTime ms={timer.setMs} onChange={ ms => mini.timerChange( { setMs: ms } ) }/>
                        <div className="flex flex-wrap justify-center gap-1">
                            { PRESETS.map( p => (
                                <Button key={p.label} type="button" variant={ timer.setMs === p.ms ? "default" : "outline" } size="xs" onClick={ () => mini.timerChange( { setMs: p.ms } ) }>{p.label}</Button>
                            ) ) }
                        </div>
                    </>
                ) }

                <div className="flex gap-2">
                    { timer.status === "running"
                        ? <Button className="flex-1" variant="secondary" onClick={mini.timerPause}><Pause/>一時停止</Button>
                        : <Button className="flex-1" onClick={mini.timerStart} disabled={ timer.status === "finished" || ( timer.mode === "down" && timer.setMs <= 0 ) }><Play/>{ timer.status === "paused" ? "再開" : "開始" }</Button> }
                    <Button variant="outline" onClick={mini.timerReset} disabled={idle}><RotateCcw/>リセット</Button>
                </div>

            </div>
        </FloatingWindow>
    );

}
