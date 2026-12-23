"use client"

import { Task, TaskNodeType } from "@/types/flow";
import { useEffect, useState } from "react";
import { redirect } from "next/navigation";
import { isLoadingAtom } from "../miscellaneous/loading-overlay";
import { useSetAtom } from "jotai/react";
import NodeMaterialsPicker from "./node-materials-picker";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { taskMinutes } from "@/lib/timer/suggest";
import { formatMinutes } from "@/components/project/journey/format";
import { MetaChip, PANEL_BUTTON_TEAL, PanelField, PanelSection, TaskPanelShell } from "./task-panel-parts";
import { Repeat, Timer } from "lucide-react";

interface Props {

    selectedNode: TaskNodeType;
    readOnly?: boolean;
    project_id: string;
    /** a 単発タスク is running / waiting for its report: no node can start meanwhile */
    spontaneousOpen?: "running" | "report" | null;

}

/** A value of the read-only panel: right-aligned text on an underline. */
const Value = ( { children }: { children: React.ReactNode } ) => (
    <p className="w-full min-h-[clamp(2rem,3.6dvh,2.75rem)] border-b border-deep py-1 text-right text-[clamp(1rem,1.05vw,1.25rem)] font-medium wrap-anywhere whitespace-pre-wrap">{children}</p>
);

/** Figma `Page / Project / Tree / SelectTask` panel: the details of the picked task and スタート. */
const NodeDataConfirmPanel = ( { selectedNode, project_id, readOnly = false, spontaneousOpen = null }: Props ) => {

    const [ data, setData ] = useState<Task>(selectedNode.data.task)
    const [ linkedCount, setLinkedCount ] = useState<number | null>( null );
    const [ isStarting, setIsStarting ] = useState(false);
    const setIsLoading = useSetAtom( isLoadingAtom )

    useEffect( ( ) => {

        setData( selectedNode.data.task )

    }, [ selectedNode ])

    const onTaskStart = () => {
        setIsStarting( true );
        setIsLoading(true);
        redirect(`/project/${project_id}/onair?nodeId=${selectedNode.id}`)
    }

    const minutes = data.isAction ? taskMinutes( data.time_limit ) : 0;
    const remaining = Math.max( 0, ( Number( data.repetitions_required ) || 0 ) - ( Number( data.repetitions_completed ) || 0 ) );

    const chips = (
        <>
            { linkedCount !== null && <MetaChip title="紐づけたマテリアル">📎 {linkedCount}</MetaChip> }
            { data.isAction && data.isLoop && <MetaChip tone="teal" title="繰り返しの進み具合"><Repeat className="size-3"/> {data.repetitions_completed ?? 0} / {data.repetitions_required}</MetaChip> }
            { minutes > 0 && <MetaChip title="目安の時間"><Timer className="size-3"/> 目安 {formatMinutes( minutes, "0分" )}</MetaChip> }
        </>
    );

    const footer = readOnly ? null : (
        ( data.isAction && !data.isCompleted ) ? (
            spontaneousOpen
                ? <button type="button" className={`${PANEL_BUTTON_TEAL} w-full`} disabled title={ spontaneousOpen === "running" ? "単発タスクが実行中です" : "単発タスクのレポートを先に提出してください" }> { spontaneousOpen === "running" ? "単発タスク実行中" : "単発タスクのレポート待ち" } </button>
                : <button type="button" className={PANEL_BUTTON_TEAL} disabled={isStarting} onClick={onTaskStart}> スタート </button>
        ) : <button type="button" className={`${PANEL_BUTTON_TEAL} w-full`} disabled> このノートは行動ではないです </button>
    );

    return (
        <TaskPanelShell title="タスク詳細" chips={chips} footer={footer}>

            <PanelField label="タスクネーム"><Value>{data.task_name}</Value></PanelField>

            <PanelField label="説明"><Value>{ stripTrailingPeriods( data.description ) || "なし" }</Value></PanelField>

            { data.isAction && (
                <>
                    <PanelSection>実行設定</PanelSection>

                    <PanelField label="時間制限"><Value>{ minutes > 0 ? formatMinutes( minutes, "0分" ) : "無制限" }</Value></PanelField>

                    { data.isLoop && <PanelField label="残りの回数"><Value>{remaining}</Value></PanelField> }
                </>
            ) }

            { !data.isRoot && (
                <div className="mt-[1.4dvh] border-t border-deep pt-3">
                    <NodeMaterialsPicker project_id={project_id} node_id={selectedNode.id} taskName={data.task_name} editable={false} onLinkedCount={setLinkedCount}/>
                </div>
            ) }

        </TaskPanelShell>
    )
}

export default NodeDataConfirmPanel
