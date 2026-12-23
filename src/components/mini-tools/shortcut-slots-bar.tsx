"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { COUNTER_MAX } from "@/lib/mini-tools/config";
import { cn } from "@/lib/utils";
import { Calculator, Folder, Plus, RotateCcw, Timer } from "lucide-react";
import { motion, useAnimationControls } from "motion/react";
import { useState, type ReactNode } from "react";
import { useMiniTools, type ToolId } from "./mini-tools-context";

const TILE = "relative flex size-[clamp(3.5rem,3.6vw,4.3125rem)] shrink-0 cursor-pointer items-center justify-center bg-surface-row text-white outline-none transition-colors hover:bg-surface-control focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface-row [&_svg]:size-[clamp(1.35rem,1.35vw,1.625rem)]";

function CountBadge( { value }: { value: number } ) {

    return (
        <span aria-hidden className="absolute -top-2 -right-1 rounded-full bg-teal px-1.5 py-0.5 text-[10px] leading-none font-bold text-white tabular-nums">
            { value > 999 ? "999+" : value }
        </span>
    );

}

/** Figma `Slot / …`: a 69px tile with its caption underneath. */
function Slot( { label, children }: { label: string; children: ReactNode } ) {

    return (
        <div className="flex flex-col items-center gap-1.5">
            {children}
            <span className="text-[11px] leading-none font-medium whitespace-nowrap text-white/85">{label}</span>
        </div>
    );

}

/**
 * The tap counter (Figma `Slot / Counter` + `Popover / MiniTools / CounterQuickControl`): a click (or Enter / Space) adds 1;
 * a right click (or Shift+F10 / the menu key) opens a small editor with − / + / the value itself / リセット.
 */
function CounterSlot( { disabled }: { disabled?: boolean } ) {

    const { counter, incrementCounter, setCounter, resetCounter } = useMiniTools();
    const pop = useAnimationControls();

    const [ open, setOpen ] = useState( false );
    const [ draft, setDraft ] = useState( "" );

    const increment = () => {
        incrementCounter();
        void pop.start( { scale: [ 1, 1.3, 1 ], transition: { duration: 0.2 } } );
    };

    const openEditor = ( e: React.MouseEvent | React.KeyboardEvent ) => {
        e.preventDefault();
        setDraft( String( counter ) );
        setOpen( true );
    };

    const commit = ( value: string ) => {
        const n = Number( value );
        if( value.trim() !== "" && Number.isFinite( n ) ) setCounter( n );
        else setDraft( String( counter ) );
    };

    const step = ( by: number ) => {
        const next = Math.min( COUNTER_MAX, Math.max( 0, counter + by ) );
        setCounter( next );
        setDraft( String( next ) );
    };

    return (
        <Slot label="カウンター">
            <Popover open={open} onOpenChange={setOpen}>
                <Tooltip>
                    <TooltipTrigger
                        render={
                            <PopoverTrigger
                                // a click counts; the popover opens from the context menu (right click / menu key) only
                                onClick={ e => { e.preventBaseUIHandler(); increment(); } }
                                onContextMenu={openEditor}
                                disabled={disabled}
                                aria-label={`カウンター（現在 ${counter}）。クリックで+1、右クリックで編集`}
                                className={TILE}
                            />
                        }
                    >
                        <motion.span animate={pop} className="inline-flex"><Plus/></motion.span>
                        <CountBadge value={counter}/>
                    </TooltipTrigger>
                    <TooltipContent>カウント: {counter}<span className="opacity-70">（クリック +1 / 右クリックで編集）</span></TooltipContent>
                </Tooltip>

                <PopoverContent className="w-56 gap-2 bg-dark p-3" side="top" align="end">
                    <p className="text-sm font-medium text-white">カウンター</p>
                    <div className="flex items-center gap-1 rounded-lg bg-surface-row p-1">
                        <Button type="button" variant="ghost" size="icon" aria-label="1減らす" onClick={ () => step( -1 ) }>−</Button>
                        <Input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={COUNTER_MAX}
                            aria-label={`カウンターの値（0〜${COUNTER_MAX.toLocaleString( "ja-JP" )}）`}
                            value={draft}
                            onFocus={ e => e.currentTarget.select() }
                            onChange={ e => setDraft( e.target.value ) }
                            onBlur={ e => commit( e.target.value ) }
                            onKeyDown={ e => { if( e.key === "Enter" ) { commit( e.currentTarget.value ); setOpen( false ); } } }
                            className="h-8 flex-1 border-0 bg-transparent text-center text-base font-bold text-teal tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <Button type="button" variant="ghost" size="icon" aria-label="1増やす" onClick={ () => step( 1 ) }>+</Button>
                    </div>
                    <Button type="button" variant="secondary" size="sm" className="self-start" onClick={ () => { resetCounter(); setDraft( "0" ); } }><RotateCcw/> リセット</Button>
                </PopoverContent>
            </Popover>
        </Slot>
    );

}

function WindowSlot( { id, label, disabled, children }: { id: ToolId; label: string; disabled?: boolean; children: ReactNode } ) {

    const { ready, windows, openTool } = useMiniTools();

    // dimmed while its window is open or minimized; a click then restores it / brings it forward
    const inUse = windows[ id ].mode !== "closed";

    return (
        <Slot label={label}>
            <Tooltip>
                <TooltipTrigger
                    render={
                        <button
                            type="button"
                            aria-label={ inUse ? `${label}（使用中）` : label }
                            disabled={!ready || disabled}
                            className={cn( TILE, inUse && "opacity-50" )}
                            onClick={ () => openTool( id ) }
                        />
                    }
                >
                    {children}
                </TooltipTrigger>
                <TooltipContent>{ inUse ? `${label}（開いています）` : label }</TooltipContent>
            </Tooltip>
        </Slot>
    );

}

type Props = {
    /** Everything is off while the task is paused or on a break (the right panel only allows a timer change then). */
    disabled?: boolean;
    /** number of materials linked to the task (badge of the 資料 slot) */
    materialsCount: number;
    onOpenMaterials: () => void;
};

/** Figma `MiniTools / ShortcutSlotsBar`: counter, calculator, mini timer and the linked materials. */
export default function ShortcutSlotsBar( { disabled, materialsCount, onOpenMaterials }: Props ) {

    const { ready } = useMiniTools();

    return (
        <div className="flex items-start gap-[clamp(.6rem,.83vw,1rem)]" role="group" aria-label="ツール・ショートカット">
            <CounterSlot disabled={!ready || disabled}/>
            <WindowSlot id="calculator" label="電卓" disabled={disabled}><Calculator/></WindowSlot>
            <WindowSlot id="timer" label="タイマー" disabled={disabled}><Timer/></WindowSlot>
            <Slot label="資料">
                <button type="button" aria-label={`資料（リンク済み ${materialsCount}件）`} disabled={disabled} className={TILE} onClick={onOpenMaterials}>
                    <Folder/>
                    { materialsCount > 0 && <CountBadge value={materialsCount}/> }
                </button>
            </Slot>
        </div>
    );

}
