import type { TableTaskRow } from "@/types/flow";
import { Zap } from "lucide-react";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

/** What the heading shows (a tree task, or the snapshot of a 単発タスク). */
type DetailTask = Pick<TableTaskRow, "task_name" | "description">;

interface Props {
    task: DetailTask;
    /** a 単発タスク (not in the tree): shows a small badge above the name */
    spontaneous?: boolean;
}

/**
 * Figma `Layout / TaskDescription`: the name (32px bold, 42px line) and the description (20px, line height 1.648) right
 * aligned with a 12px gap. No chips (stage, repetitions, today's plan): the Figma frame has none.
 */
const OnAirTaskHeading = ( { task, spontaneous = false }: Props ) => {

    const description = stripTrailingPeriods( task.description?.trim() );

    return (
        <section aria-label="現在のタスク" className="flex flex-col items-end gap-[1.1dvh] text-right text-white">

            { spontaneous && (
                <span className="inline-flex items-center gap-1 rounded-full bg-warning px-2.5 py-1 text-[clamp(.65rem,.73vw,.875rem)] leading-none font-bold whitespace-nowrap text-black [&_svg]:size-3"><Zap/>単発タスク（ツリー外）</span>
            ) }

            <h1 className="line-clamp-2 text-[clamp(1.35rem,1.67vw,2rem)] leading-[1.3125] font-bold break-words">{ task.task_name }</h1>

            <p title={description || undefined} className="line-clamp-3 text-[clamp(.9rem,1.04vw,1.25rem)] leading-[1.648] font-medium whitespace-pre-wrap">
                { description || "説明はありません" }
            </p>

        </section>
    );

};

export default OnAirTaskHeading;
