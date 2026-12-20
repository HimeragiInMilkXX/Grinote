import { stripTrailingPeriods } from "@/lib/text/trailing-period"
import type { RoadmapOperation } from "@/lib/phases/types";

export function RoadmapOperations({ operations, upcoming }: {
    operations: RoadmapOperation[];
    upcoming: Record<string, string>;
}) {
    return (
        <ul className="grid gap-2 text-sm">
            {operations.map((operation, index) => (
                <li key={index} className="rounded-lg border p-2">
                    {operation.kind === "add" || operation.kind === "edit" ? (
                        <>
                            <p className="font-medium">{operation.kind === "add" ? "追加" : `編集（${upcoming[operation.phaseId]}）`}　{stripTrailingPeriods(operation.draft.title)}</p>
                            {Object.entries({
                                "説明": operation.draft.description,
                                "到達目標": operation.draft.objective,
                                "完了の目安": operation.draft.completion_criteria,
                            }).map(([name, value]) => value !== undefined && <p className="whitespace-pre-wrap wrap-anywhere" key={name}>{name}　{stripTrailingPeriods(value) || "（空欄）"}</p>)}
                        </>
                    ) : <p>{operation.kind === "skip" ? "スキップ" : operation.kind === "delete" ? "削除" : operation.kind === "restore" ? "スキップを取り消す" : operation.direction === -1 ? "上へ移動" : "下へ移動"}　{upcoming[operation.phaseId]}</p>}
                </li>
            ))}
        </ul>
    );
}
