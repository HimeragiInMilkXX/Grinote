"use client"

import { DurationField } from "@/components/ui/duration-field";
import z from "zod/v4";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TaskNodeType } from "@/types/flow";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Checkbox } from "../ui/checkbox";
import { useEffect, useState } from "react";
import { useReactFlow } from "@xyflow/react";
import { isLoadingAtom } from "../miscellaneous/loading-overlay";
import { useSetAtom } from "jotai/react";
import NodeMaterialsPicker from "./node-materials-picker";
import { MetaChip, PANEL_BUTTON_DANGER, PANEL_BUTTON_DARK, PANEL_BUTTON_TEAL, PANEL_INPUT, PanelField, PanelSection, TaskPanelShell } from "./task-panel-parts";
import { taskMinutes } from "@/lib/timer/suggest";
import { formatMinutes } from "@/components/project/journey/format";
import { Repeat, Timer } from "lucide-react";

interface Props {

    selectedNode: TaskNodeType;
    requiresSaveAction: () => void;
    project_id: string;
    /** the user chose タスクを編集 in the menu: open straight in edit mode */
    startEditing?: boolean;
    /** 削除: the parent confirms and removes the node */
    onDelete: () => void;

}

export const nodeDetailsFormSchema = z.object({

    task_name: z.string().min( 1, "タスク名を入力してください" ),
    bg_color: z.string().optional(),
    text_color: z.string().optional(),
    description: z.string().optional(),

    isAction: z.boolean(),

    time_limit: z.object({

        hours: z.number().min(0, "時間は0以上で指定してください").max(10, "時間は10以下で指定してください"),
        minutes: z.number().min(0, "分は0以上で指定してください").max(59, "分は59以下で指定してください"),
        seconds: z.number().min(0, "秒は0以上で指定してください").max(59, "秒は59以下で指定してください")

        }).refine(
            val => ( val.hours > 0 || val.minutes > 0 || val.seconds > 0 ) && val.hours * 3600 + val.minutes * 60 + val.seconds >= 120,
            { message: "制限時間は2分以上で指定してください" }
        ).optional(),

    isLoop: z.boolean(),
    repetitions_required: z.coerce.number().min( 2, "繰り返し回数は2回以上で指定してください" )

})

const COLOR_INPUT = "h-8 w-24 cursor-pointer rounded-none border-0 bg-transparent p-0 shadow-none disabled:opacity-60";

/** Figma `Page / Project / Tree / Edit` panel: the details of the selected node (編集 turns the fields on, 保存 applies them to the canvas). */
const NodeDataDisplayEditor = ( { selectedNode, requiresSaveAction, project_id, startEditing = false, onDelete }: Props ) => {

    const form = useForm({

        resolver: zodResolver( nodeDetailsFormSchema ),

        defaultValues: {

            ...selectedNode.data.task

        }

    })

    const isLoop = useWatch({

        control: form.control,
        name: 'isLoop'

    })

    const isAction = useWatch({

        control: form.control,
        name: 'isAction'

    })

    const [ isEditing, setIsEditing ] = useState<boolean>( startEditing )
    const [ linkedCount, setLinkedCount ] = useState<number | null>( null )
    const setIsLoading = useSetAtom(isLoadingAtom);
    const { isSubmitting } = form.formState;

    const { updateNode } = useReactFlow();

    const onSubmit = async ( data: z.infer<typeof nodeDetailsFormSchema> ) => {

        setIsEditing( false )
        setIsLoading( true )

        updateNode( selectedNode.id, () => ({

            data: {

                label: data.task_name,
                task: {

                    ...data,
                    repetitions_completed: selectedNode.data.task.repetitions_completed ?? 0,
                    isRoot: selectedNode.data.task.isRoot ?? false,
                    isCompleted: selectedNode.data.task.isCompleted ?? false

                }

            }

        }))

        setIsLoading( false );

        requiresSaveAction()

    }

    useEffect( ( ) => {

        setIsEditing( startEditing );
        form.reset( selectedNode.data.task );
        form.setValues( selectedNode.data.task )

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ selectedNode, startEditing ])

    const task = selectedNode.data.task;
    const minutes = task.isAction ? taskMinutes( task.time_limit ) : 0;

    const chips = (
        <>
            { linkedCount !== null && <MetaChip title="紐づけたマテリアル">📎 {linkedCount}</MetaChip> }
            { task.isAction && task.isLoop && <MetaChip tone="teal" title="繰り返しの進み具合"><Repeat className="size-3"/> {task.repetitions_completed ?? 0} / {task.repetitions_required}</MetaChip> }
            { minutes > 0 && <MetaChip title="目安の時間"><Timer className="size-3"/> 目安 {formatMinutes( minutes, "0分" )}</MetaChip> }
        </>
    );

    return (
        <TaskPanelShell
            title="タスク詳細"
            chips={chips}
            footer={ isEditing
                ? (
                    <>
                        <button type="button" className={PANEL_BUTTON_DARK} onClick={() => { form.reset( selectedNode.data.task ); setIsEditing( false ); }}> 取消 </button>
                        <button type="submit" form="node-details-form" className={PANEL_BUTTON_TEAL} disabled={isSubmitting}> { isSubmitting ? "送信中..." : "保存" } </button>
                    </>
                )
                : (
                    <>
                        <button type="button" className={PANEL_BUTTON_TEAL} onClick={() => setIsEditing( true )}> 編集 </button>
                        <button type="button" className={PANEL_BUTTON_DANGER} onClick={onDelete}> 削除 </button>
                    </>
                )}
        >

            <form id="node-details-form" onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-[clamp(.5rem,1.6dvh,1.25rem)]">

                {/* Task Name */}
                <Controller
                    name="task_name"
                    disabled={!isEditing}
                    control={form.control}
                    render={ ( { field, fieldState } ) => (
                        <PanelField label="タスクネーム" htmlFor="node-details-form-task-name" error={fieldState.error?.message}>
                            <Input { ...field } id="node-details-form-task-name" className={PANEL_INPUT} aria-invalid={fieldState.invalid} placeholder="ちょっとだけでも、これを達成するぞ！" autoComplete="off" />
                        </PanelField>
                    )}
                />

                {/* Bg Color */}
                <Controller
                    name="bg_color"
                    control={form.control}
                    disabled={!isEditing}
                    render={ ( { field, fieldState } ) => (
                        <PanelField label="ノード色" htmlFor="node-details-form-bg-color" error={fieldState.error?.message}>
                            <Input { ...field } id="node-details-form-bg-color" type="color" className={COLOR_INPUT} aria-invalid={fieldState.invalid} placeholder="かっこいいのを選ぼう！" autoComplete="off" />
                        </PanelField>
                    )}
                />

                {/* Text Color */}
                <Controller
                    name="text_color"
                    control={form.control}
                    disabled={!isEditing}
                    render={ ( { field, fieldState } ) => (
                        <PanelField label="テキスト色" htmlFor="node-details-form-text-color" error={fieldState.error?.message}>
                            <Input { ...field } id="node-details-form-text-color" type="color" className={COLOR_INPUT} aria-invalid={fieldState.invalid} placeholder="かっこいいのを選ぼう！" autoComplete="off" />
                        </PanelField>
                    )}
                />

                {/* Description */}
                <Controller
                    name="description"
                    control={form.control}
                    disabled={!isEditing}
                    render={ ( { field, fieldState } ) => (
                        <PanelField label="説明（選択）" htmlFor="node-details-form-description" error={fieldState.error?.message}>
                            <Textarea { ...field } id="node-details-form-description" className={`${PANEL_INPUT} max-h-[16vh] min-h-[clamp(4rem,9dvh,6rem)] resize-none`} aria-invalid={fieldState.invalid} placeholder="説明入れたほうがわかりやすい！" autoComplete="off" />
                        </PanelField>
                    )}
                />

                <PanelSection dim={!isAction} addon={
                    <Controller
                        name="isAction"
                        control={form.control}
                        disabled={!isEditing}
                        render={ ( { field } ) => (
                            <Checkbox
                                id="node-details-form-is-action"
                                aria-label="行動にする"
                                disabled={!isEditing}
                                className="select-none border-white/70"
                                checked={ field.value }
                                onCheckedChange={field.onChange}
                            />
                        )}
                    />
                }> 実行設定 </PanelSection>

                {/* Time Limit */}
                <Controller
                    name="time_limit"
                    control={form.control}
                    disabled={!isEditing}
                    render={({ field, fieldState }) => (
                        <PanelField label="時間制限" htmlFor="node-details-form-time-limit" error={fieldState.error?.message}>
                            <p className="text-[0.7rem] text-white/60">＊設定しないなら無制限　＊参考値なので実際は柔軟にやりましょう</p>
                            <DurationField
                                id="node-details-form-time-limit"
                                value={field.value}
                                onChange={field.onChange}
                                maxHours={10}
                                disabled={!isEditing || !isAction}
                                aria-invalid={fieldState.invalid}
                                className="mt-1 justify-end"
                            />
                        </PanelField>
                    )}
                />

                {/* Repetition Related */}
                <Controller
                    name="repetitions_required"
                    control={form.control}
                    disabled={!isEditing}
                    render={ ( { field, fieldState } ) => (
                        <PanelField
                            label="繰り返す回数"
                            htmlFor="node-details-form-reptitions-required"
                            error={fieldState.error?.message}
                            labelAddon={
                                <Controller
                                    name="isLoop"
                                    control={form.control}
                                    disabled={!isEditing}
                                    render={({ field: loop }) => (
                                        <Checkbox
                                            id="node-details-form-isLoop"
                                            aria-label="繰り返しにする"
                                            disabled={!isEditing || !isAction}
                                            className="select-none border-white/70"
                                            checked={ loop.value }
                                            onCheckedChange={loop.onChange}
                                        />
                                    )}
                                />
                            }
                        >
                            <Input { ...field } value={field.value == null ? "" : String(field.value)} disabled={!isLoop || !isEditing || !isAction} id="node-details-form-reptitions-required" type="number" step={1} className={PANEL_INPUT} aria-invalid={fieldState.invalid} placeholder="練習なら毎日ちょっとでもやらないと！" autoComplete="off" />
                        </PanelField>
                    )}
                />

            </form>

            {/* the root goal can't hold materials */}
            { !task.isRoot && (
                <div className="mt-[1.4dvh] border-t border-deep pt-3">
                    <NodeMaterialsPicker project_id={project_id} node_id={selectedNode.id} taskName={task.task_name} onLinkedCount={setLinkedCount}/>
                </div>
            ) }

        </TaskPanelShell>
    )
}

export default NodeDataDisplayEditor
