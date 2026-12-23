import { CircleCheck, CircleDot, Clock, FastForward, NotebookPen } from "lucide-react";
import { phaseStatusLabel, type PhaseOption } from "@/lib/phases/roadmap";
import { cn } from "@/lib/utils";

/** Figma roadmap status pill (`bg-dark rounded-full h-[26px] px-[9px] text-[12px] text-white`). */
export function PhaseStatusBadge( { phase, className }: { phase: PhaseOption; className?: string } ) {

    const Icon = phase.status === "active" && phase.review_ready_at
        ? NotebookPen
        : { active: CircleDot, upcoming: Clock, completed: CircleCheck, skipped: FastForward }[ phase.status ];

    return (
        <span className={cn( "inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-full bg-dark px-[9px] text-xs font-normal whitespace-nowrap text-white", className )}>
            <Icon className="size-3.5 shrink-0" aria-hidden/>
            {phaseStatusLabel( phase )}
        </span>
    );

}
