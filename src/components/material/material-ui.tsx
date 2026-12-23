import { MaterialType, materialTypeCaptions } from "@/types/materials";
import { cn } from "@/lib/utils";
import { AudioLines, File, Globe, SquarePen, type LucideIcon } from "lucide-react";
import { format } from "date-fns";

/** Icon and colours of each material type (Figma `Materials / Type / …`: Readonly mint, Memo rose, Media lavender, External amber). */
export const MATERIAL_TYPE_META: Record<MaterialType, { icon: LucideIcon, text: string, tint: string, /** 説明 line of the type select */ hint: string }> = {

    readonlys: { icon: File, text: "text-mint", tint: "bg-mint-tint", hint: "PDF・画像" },
    memos: { icon: SquarePen, text: "text-rose", tint: "bg-rose-tint", hint: "リッチテキスト" },
    playables: { icon: AudioLines, text: "text-lavender", tint: "bg-lavender-tint", hint: "動画・音声" },
    externals: { icon: Globe, text: "text-amber", tint: "bg-amber-tint", hint: "Webページ・URL" },

}

/** The 114×33 type badge of the list and of the viewer header. */
export const MaterialTypeBadge = ( { type, className }: { type: MaterialType, className?: string } ) => {

    const meta = MATERIAL_TYPE_META[ type ];

    return (
        <span className={cn( "inline-flex h-[33px] w-[114px] shrink-0 items-center justify-center text-[17px] leading-none font-semibold whitespace-nowrap", meta.tint, meta.text, className )}>
            { materialTypeCaptions[ type ] }
        </span>
    );

}

/** Figma `Materials / Icon / …` */
export const MaterialTypeIcon = ( { type, className }: { type: MaterialType, className?: string } ) => {

    const Icon = MATERIAL_TYPE_META[ type ].icon;

    return <Icon aria-hidden strokeWidth={1.75} className={cn( "size-6 shrink-0 text-white", className )}/>;

}

/** `2026.11.02` (Figma list and viewer footers). */
export const formatMaterialDate = ( iso: string ) => format( new Date( iso ), "yyyy.MM.dd" );

const PALETTE: Record<string, string> = {

    "#60ddc5": "ミント",
    "#f3a3b8": "ローズ",
    "#c4b4f6": "ラベンダー",
    "#f5ca83": "アンバー",

}

/** Name of a palette colour (Figma colour column), the hex code for any other colour. */
export const colorText = ( color: string | null | undefined ) => {

    const hex = ( color ?? "" ).trim();

    if( hex === "" ) return "なし";

    return PALETTE[ hex.toLowerCase() ] ?? hex.toUpperCase();

}

/** Colour square of the list (a faint border keeps dark colours visible on the plum rows). */
export const ColorSwatch = ( { color, className }: { color: string | null | undefined, className?: string } ) => (

    <span aria-hidden className={cn( "inline-block size-[19px] shrink-0 rounded-[4px] border border-white/25", className )} style={{ backgroundColor: color || "transparent" }}/>

)

/** The Figma label of a form field (16px medium). */
export const FIELD_LABEL = "text-[16px] leading-normal font-medium text-white";

/** Columns of the table (Figma: 440 / 174 / 183 / 215 / 228 of 1240px, plus the ラベル column the live list keeps), as ratios so it fits every width. */
export const MATERIAL_COLUMNS = "grid-cols-[minmax(0,3.3fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1.15fr)_minmax(0,1.05fr)_minmax(0,1.05fr)]";
