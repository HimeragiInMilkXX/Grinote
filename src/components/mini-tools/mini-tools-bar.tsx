"use client";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { Calculator, Timer } from "lucide-react";
import type { ReactNode } from "react";
import CounterButton from "./counter-button";
import { useMiniTools, type ToolId } from "./mini-tools-context";

function ToolButton( { id, label, children }: { id: ToolId; label: string; children: ReactNode } ) {

    const { ready, windows, openTool } = useMiniTools();

    // dimmed while its window is open or minimized; a click then restores it / brings it forward
    const inUse = windows[ id ].mode !== "closed";

    return (
        <Tooltip>
            <TooltipTrigger
                render={
                    <Button
                        variant="outline"
                        size="icon"
                        aria-label={ inUse ? `${label}（使用中）` : label }
                        disabled={!ready}
                        className={cn( inUse && "opacity-50" )}
                        onClick={ () => openTool( id ) }
                    />
                }
            >
                {children}
            </TooltipTrigger>
            <TooltipContent>{ inUse ? `${label}（開いています）` : label }</TooltipContent>
        </Tooltip>
    );

}

/** Counter, calculator and mini timer, shown while a task is on air. */
export default function MiniToolsBar() {

    const { ready } = useMiniTools();

    return (
        <div className="flex items-center gap-1.5" role="group" aria-label="ミニツール">
            <CounterButton disabled={!ready}/>
            <ToolButton id="calculator" label="電卓"><Calculator/></ToolButton>
            <ToolButton id="timer" label="タイマー"><Timer/></ToolButton>
        </div>
    );

}
