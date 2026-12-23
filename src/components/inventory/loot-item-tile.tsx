import Image from "next/image";
import { itemImage, type ItemKind } from "@/lib/inventory/catalog";
import { cn } from "@/lib/utils";

const TONES = {
    teal: { card: "border-teal/50", pill: "border-teal/55 text-teal", dot: "bg-teal" },
    amber: { card: "border-warning/50", pill: "border-warning/55 text-warning", dot: "bg-warning" },
    muted: { card: "border-white/15", pill: "border-white/20 text-white/70", dot: "bg-white/60" },
} as const;

export type LootItemTone = keyof typeof TONES;

type Props = {
    kind: ItemKind;
    itemKey: string;
    name: string;
    quantity: number;
    /** Added after the quantity in the pill, e.g. 大好物 → "×2・大好物". */
    label?: string;
    tone?: LootItemTone;
    className?: string;
};

/**
 * Figma `Card / LootItemTile` (132×128): the item's own icon in the 48px slot, its name and a quantity pill.
 * Shared by the inventory and the task rewards (Slice 6).
 */
export default function LootItemTile( { kind, itemKey, name, quantity, label, tone = "teal", className }: Props ) {

    const t = TONES[ tone ];

    return (
        <div className={cn( "flex h-32 w-[8.25rem] flex-col items-center justify-center gap-1.5 border bg-panel", t.card, className )}>

            <span className="flex size-12 items-center justify-center bg-selected">
                <Image src={itemImage( kind, itemKey )} alt="" width={48} height={48} className="size-full object-contain"/>
            </span>

            <p className="max-w-full truncate px-2 text-xs font-semibold text-white">{name}</p>

            <span className={cn( "flex items-center gap-1.5 rounded-full border bg-deep px-2.5 py-1 text-xs font-medium whitespace-nowrap", t.pill )}>
                <span aria-hidden className={cn( "size-[7px] rounded-full", t.dot )}/>
                ×{quantity}{ label && `・${label}` }
            </span>

        </div>
    );

}
