import Image from "next/image";
import { itemImage, type ItemKind } from "@/lib/inventory/catalog";
import { cn } from "@/lib/utils";

const TONES = {
    teal: "text-teal",
    amber: "text-warning",
    muted: "text-white/55",
} as const;

export type LootChipTone = keyof typeof TONES;

type Props = {
    kind: ItemKind;
    itemKey: string;
    name: string;
    quantity: number;
    /** after the quantity, e.g. 大好物 → "×2・大好物" */
    label?: string;
    tone?: LootChipTone;
    /** a locked / stored item is drawn in grey */
    dimmed?: boolean;
    className?: string;
};

/** Figma `Loot / …` (252×61): the item's own icon in a 34px slot, its name and "×quantity・note". A row of these scrolls on the task complete page. */
export default function LootChip( { kind, itemKey, name, quantity, label, tone = "muted", dimmed = false, className }: Props ) {

    return (
        <div className={cn( "flex h-[61px] w-[252px] shrink-0 items-center gap-3 overflow-hidden bg-surface-row px-4", className )}>

            <span className="flex size-[34px] shrink-0 items-center justify-center bg-selected">
                <Image src={itemImage( kind, itemKey )} alt="" width={34} height={34} className={cn( "size-full object-contain", dimmed && "grayscale" )}/>
            </span>

            <span className="flex min-w-0 flex-col justify-center gap-0.5 leading-tight whitespace-nowrap">
                <span className="truncate text-[15px] font-medium text-white">{name}</span>
                <span className={cn( "truncate text-xs", TONES[ tone ] )}>×{quantity}{ label && `・${label}` }</span>
            </span>

        </div>
    );

}
