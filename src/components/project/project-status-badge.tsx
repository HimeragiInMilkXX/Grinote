import type { ProjectStatus } from "@/lib/phases/types";
import { cn } from "@/lib/utils";

/** Figma `Badge / ProjectStatus` (2204:5833): 進行中 / 一時停止 / 完了 / アーカイブ. */
const STATUS: Record<ProjectStatus, { label: string; tone: string; dot: string }> = {
    active: { label: "進行中", tone: "border-teal/55 text-teal", dot: "bg-teal" },
    paused: { label: "一時停止", tone: "border-warning/55 text-warning", dot: "bg-warning" },
    completed: { label: "完了", tone: "border-info/55 text-info", dot: "bg-info" },
    archived: { label: "アーカイブ", tone: "border-[#bfa9b8]/55 text-white/55", dot: "bg-[#bfa9b8]" },
};

export default function ProjectStatusBadge( { status, className }: { status: ProjectStatus; className?: string } ) {

    const { label, tone, dot } = STATUS[ status ];

    return (
        <span className={cn( "inline-flex items-center gap-1.5 rounded-full border bg-deep px-2.5 py-1 text-xs leading-none font-medium whitespace-nowrap", tone, className )}>
            <span aria-hidden className={cn( "size-[7px] rounded-full", dot )}/>
            {label}
        </span>
    );

}
