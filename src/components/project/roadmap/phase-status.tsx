import { CircleCheck, CircleDot, Clock, FastForward, NotebookPen } from "lucide-react";
import { phaseStatusLabel, type PhaseOption } from "@/lib/phases/roadmap";

export function PhaseStatusBadge({ phase }: { phase: PhaseOption }) {
    const Icon = phase.status === "active" && phase.review_ready_at
        ? NotebookPen
        : { active: CircleDot, upcoming: Clock, completed: CircleCheck, skipped: FastForward }[phase.status];
    return <span className="inline-flex items-center gap-1 rounded-full border bg-muted px-2 py-0.5 text-xs font-medium"><Icon className="size-3.5" aria-hidden/>{phaseStatusLabel(phase)}</span>;
}
