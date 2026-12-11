"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { COUNTER_MAX } from "@/lib/mini-tools/config";
import { Hash, RotateCcw } from "lucide-react";
import { motion, useAnimationControls } from "motion/react";
import { useState } from "react";
import { useMiniTools } from "./mini-tools-context";

/**
 * The tap counter: a click (or Enter / Space) adds 1; a right click (or Shift+F10 / the menu key)
 * opens a small editor to type a value or reset it. It has no window, so it never dims.
 */
export default function CounterButton( { disabled }: { disabled?: boolean } ) {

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

    const save = () => {
        const n = Number( draft );
        if( draft.trim() !== "" && Number.isFinite( n ) ) setCounter( n );
        setOpen( false );
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <Tooltip>
                <TooltipTrigger
                    render={
                        <PopoverTrigger
                            // a click counts; the popover opens from the context menu (right click / menu key) only
                            onClick={ e => { e.preventBaseUIHandler(); increment(); } }
                            onContextMenu={openEditor}
                            render={
                                <Button
                                    variant="outline"
                                    size="icon"
                                    aria-label={`カウンター（現在 ${counter}）。クリックで+1、右クリックで編集`}
                                    disabled={disabled}
                                />
                            }
                        />
                    }
                >
                    <motion.span animate={pop} className="inline-flex"><Hash/></motion.span>
                </TooltipTrigger>
                <TooltipContent>カウント: {counter}<span className="opacity-70">（クリック +1 / 右クリックで編集）</span></TooltipContent>
            </Tooltip>

            <PopoverContent className="w-56" side="bottom" align="end">
                <form className="flex flex-col gap-2" onSubmit={ e => { e.preventDefault(); save(); } }>
                    <label className="text-xs text-muted-foreground" htmlFor="mini-counter-input">カウンターの値（0〜{COUNTER_MAX.toLocaleString( "ja-JP" )}）</label>
                    <div className="flex gap-1.5">
                        <Input
                            id="mini-counter-input"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={COUNTER_MAX}
                            autoFocus
                            value={draft}
                            onFocus={ e => e.currentTarget.select() }
                            onChange={ e => setDraft( e.target.value ) }
                        />
                        <Button type="button" variant="outline" size="icon" aria-label="0にリセット" title="0にリセット" onClick={ () => { resetCounter(); setOpen( false ); } }><RotateCcw/></Button>
                    </div>
                    <Button type="submit" size="sm">保存</Button>
                </form>
            </PopoverContent>
        </Popover>
    );

}
