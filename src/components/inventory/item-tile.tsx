"use client";

import Image from "next/image";
import { Lock } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { itemImage, type ItemKind } from "@/lib/inventory/catalog";
import { cn } from "@/lib/utils";

interface ItemTileProps {
    kind: ItemKind;
    itemKey: string;
    name: string;
    quantity?: number;
    /** "x / max" display (enhancements). */
    max?: number;
    locked?: boolean;
    /** Small corner label (preference). */
    badge?: { text: string; className: string } | null;
    tooltip: React.ReactNode;
    onClick?: () => void;
    size?: "sm" | "md";
}

/** One inventory slot: icon, quantity and a hover tooltip with the expected effect. */
export function ItemTile( { kind, itemKey, name, quantity, max, locked, badge, tooltip, onClick, size = "md" }: ItemTileProps ) {

    const empty = quantity !== undefined && quantity <= 0;
    const px = size === "sm" ? 44 : 64;

    return (
        <Tooltip>
            <TooltipTrigger
                render={
                    <button
                        type="button"
                        onClick={onClick}
                        className={cn(
                            "relative flex flex-col items-center gap-1 rounded-xl border bg-card p-2 transition-all cursor-pointer hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-ring",
                            empty && "opacity-45",
                        )}
                    />
                }
            >
                <Image src={itemImage( kind, itemKey )} alt={name} width={px} height={px} className={cn( "select-none", locked && "grayscale" )}/>
                { locked && <Lock className="absolute top-1.5 left-1.5 size-4 text-muted-foreground"/> }
                { badge && <span className={cn( "absolute top-1 right-1 rounded-full px-1.5 text-[10px] font-semibold leading-4", badge.className )}>{badge.text}</span> }
                <span className="max-w-[5.5rem] truncate text-xs">{name}</span>
                { quantity !== undefined && (
                    <span className="text-xs font-semibold tabular-nums">×{quantity}{ max !== undefined ? ` / ${max}` : "" }</span>
                )}
            </TooltipTrigger>
            <TooltipContent className="max-w-72">
                <div className="flex flex-col gap-1 py-0.5">{tooltip}</div>
            </TooltipContent>
        </Tooltip>
    );

}

export const PREFERENCE_BADGE = {
    preferred: { text: "好物", className: "bg-pink-100 text-pink-700" },
    neutral: { text: "ふつう", className: "bg-slate-100 text-slate-600" },
    disliked: { text: "苦手", className: "bg-sky-100 text-sky-700" },
} as const;
