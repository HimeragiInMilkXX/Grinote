"use client"

import type { Task } from "@/types/flow"
import type { ScheduleHighlight } from "@/lib/schedule/types"
import { useReactFlow } from "@xyflow/react"
import { taskMinutes } from "@/lib/timer/suggest"
import { formatMinutes } from "@/components/project/journey/format"
import { cn } from "cn"
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

type Status = { label: string, className: string }

type Props = { nodeId: string, task: Task, isRunning: boolean, scheduled?: ScheduleHighlight }
    & React.ComponentProps<"div">

/**
 * Read-only details of a node while a task is running or its report is pending (the tree can't be
 * edited then, so the tooltip shows more instead of edit hints). Rendered only when it opens.
 *
 * It's used as the Base UI tooltip popup (`render` of `TooltipContent`), so it must pass the props it
 * gets (ref, hover handlers, data-open/closed, className) to its root element, or the tooltip never closes.
 * `children` (the shadcn arrow) is dropped, like the plain `<div>` popups do.
 */
export default function ActiveTaskTooltip( { nodeId, task, isRunning, scheduled, className, children: _arrow, ...rest }: Props ) {

    const { getEdges, getNode } = useReactFlow()

    const children = getEdges().filter( e => e.source === nodeId ).map( e => getNode( e.target )?.data as { task?: Task } | undefined )
    const childrenLeft = children.filter( c => c?.task && !c.task.isCompleted ).length

    const status: Status =
        isRunning ? { label: "実行中", className: "bg-rose-500 text-white" }
        : task.isRoot ? { label: "最終目標", className: "bg-gray-800 text-white" }
        : task.isCompleted ? { label: "完了", className: "bg-emerald-600 text-white" }
        : !task.isAction ? { label: "グループ", className: "bg-gray-200 text-gray-800" }
        : childrenLeft > 0 ? { label: `サブタスク待ち（残り${childrenLeft}）`, className: "bg-amber-200 text-amber-900" }
        : { label: "開始できます（タスク終了後）", className: "bg-sky-100 text-sky-900" }

    const minutes = taskMinutes( task.time_limit )
    const required = Math.max( 1, Number( task.repetitions_required ) || 1 )

    return (
        <div {...rest} className={cn( className, "flex max-w-72 flex-col items-start gap-1.5 bg-white/90 p-1 text-left text-gray-800" )}>
            <div className="flex flex-wrap items-center gap-1.5">
                <span className={`rounded px-1.5 py-px text-[10px] font-bold ${status.className}`}>{ status.label }</span>
                { task.isAction && <span className="text-[10px] text-gray-500">{ task.isLoop ? "繰り返しタスク" : "1回のタスク" }</span> }
            </div>

            <p className="font-semibold break-words">{ task.task_name }</p>

            { task.description && <p className="whitespace-pre-wrap break-words text-gray-600">{ stripTrailingPeriods( task.description ) }</p> }

            { task.isAction && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-[11px]">
                    <dt className="text-gray-500">目標時間</dt>
                    <dd>{ minutes > 0 ? `${formatMinutes( minutes, "0分" )}／回` : "未設定" }</dd>
                    { task.isLoop && <>
                        <dt className="text-gray-500">進み具合</dt>
                        <dd>{ Math.min( required, Number( task.repetitions_completed ) || 0 ) } / { required } 回</dd>
                    </> }
                    { scheduled && <>
                        <dt className="text-gray-500">今日の予定</dt>
                        <dd>{ scheduled.count }回</dd>
                    </> }
                </dl>
            ) }

            <small className="text-gray-500">{ isRunning ? "作業中のタスクです" : "タスク実行中・レポート提出前は編集できません" }</small>
        </div>
    )

}
