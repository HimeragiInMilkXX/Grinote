"use client";

import Image from "next/image";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { itemImage } from "@/lib/inventory/catalog";
import type { ActiveEffectView } from "@/lib/inventory/effects";
import { format } from "date-fns";

/** Chips of the active enhancement effects (character page, tree corner). */
export function ActiveEffects( { effects, compact = false }: { effects: ActiveEffectView[]; compact?: boolean } ) {

    if( !effects.length ) return null;

    return (
        <div className="flex flex-wrap gap-1.5">
            { effects.map( e => (
                <Tooltip key={e.key}>
                    <TooltipTrigger render={<div className="flex items-center gap-1.5 rounded-full border bg-card/95 px-2 py-1 text-xs shadow-sm cursor-default backdrop-blur"/>}>
                        <Image src={itemImage( "enhancement", e.key )} alt="" width={compact ? 18 : 22} height={compact ? 18 : 22}/>
                        { !compact && <span className="font-medium">{e.name}</span> }
                        <span className="tabular-nums text-muted-foreground">残り{e.remaining}{e.unit}</span>
                    </TooltipTrigger>
                    <TooltipContent>
                        <div className="flex flex-col gap-0.5">
                            <span className="font-semibold">{e.name}（発動中）</span>
                            <span>{e.description}</span>
                            <span>残り {e.remaining} {e.unit === "タスク" ? "タスク" : "回の食事"}</span>
                            { Date.parse( e.activatedAt ) > 0 && <span className="opacity-70">使用: {format( new Date( e.activatedAt ), "M/d HH:mm" )}</span> }
                        </div>
                    </TooltipContent>
                </Tooltip>
            ) ) }
        </div>
    );

}
