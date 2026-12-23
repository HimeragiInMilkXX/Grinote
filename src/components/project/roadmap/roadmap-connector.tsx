import { cn } from "@/lib/utils";
import { Check, Circle, X } from "lucide-react";

/** Skew of the Figma roadmap parallelograms (`skewX(-11.48deg)`, tan ≈ 0.203). */
export const ROADMAP_SKEW_DEG = 11.48;
export const ROADMAP_SLANT = Math.tan( ROADMAP_SKEW_DEG * Math.PI / 180 );

/**
 * Figma `Roadmap / Connector / 2px` (`2167:4011`): curved 2px white S-curve linking two parallelograms along the slant,
 * with `14px` white endpoint handles.
 */
export function RoadmapConnector( { className }: { className?: string } ) {

    return (
        <div aria-hidden className={cn( "pointer-events-none relative flex h-[clamp(3.25rem,8.5dvh,6.5rem)] w-6 shrink-0 items-center justify-center", className )}>
            <svg viewBox="0 0 24 104" fill="none" className="h-full w-6 overflow-visible">
                <path d="M22 0 C22 44, 2 60, 2 104" stroke="#ffffff" strokeWidth="2" strokeLinecap="round"/>
                <circle cx="22" cy="0" r="6" fill="#ffffff"/>
                <circle cx="2" cy="104" r="6" fill="#ffffff"/>
            </svg>
        </div>
    );

}

export type PhaseCornerStatus = "confirmed" | "pending" | "rejected";

/**
 * Figma `Reference / RoadmapStatusIconLegend` (`2167:4013`): 24×24 stroke-only Lucide icon centered on the top-right
 * corner point of a parallelogram in Counselling (`confirmed`: `#00BD9D`, `pending`: `#F5C451`, `rejected`: `#FF5656`).
 */
export function PhaseCornerIcon( { status, className }: { status: PhaseCornerStatus; className?: string } ) {

    const Icon = status === "confirmed" ? Check : status === "rejected" ? X : Circle;
    const tone = status === "confirmed" ? "text-teal" : status === "rejected" ? "text-destructive" : "text-warning";
    const label = status === "confirmed" ? "確認済み" : status === "rejected" ? "要修正" : "AIチェックが必要";

    return (
        <span aria-label={label} title={label} className={cn( "pointer-events-none flex size-6 items-center justify-center", tone, className )}>
            <Icon className="size-6" strokeWidth={2.2}/>
        </span>
    );

}

/** Splits `completion_criteria` into numbered items, always showing at least 3 numbered slots (Q132). */
export function splitCriteria( text: string | null | undefined ): { text: string; defined: boolean }[] {

    const lines = ( text ?? "" )
        .split( /\r?\n/ )
        .map( line => line.replace( /^\s*(?:\d+[.)．、）]|[①-⑳]|[・\-*●○])\s*/, "" ).trim() )
        .filter( Boolean );

    const items: { text: string; defined: boolean }[] = lines.map( line => ( { text: line, defined: true } ) );

    while( items.length < 3 ) {
        const n = items.length + 1;
        items.push( { text: `完了の目安${n}は未設定です。アシスタントに相談できます`, defined: false } );
    }

    return items;

}
