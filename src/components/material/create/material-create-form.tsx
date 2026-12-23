"use client"

import { Controller, FormProvider, SubmitHandler, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { materialCreateFormSchema, MaterialCreateFormInput, MaterialCreateFormOutput } from "./material-create-panel"
import { MaterialType, materialTypeCaptions, MaterialTypeCaptions } from "@/types/materials";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { useMemo, useRef, useState } from "react";
import { Sparkles, Upload, X } from "lucide-react";
import MaterialCommonFields from "../material-common-fields";
import { detectMaterialType } from "@/lib/materials/detect-type";
import { NodeChecklist } from "../link/link-nodes-dialog";
import { orderNodesByTree, PickerNode } from "@/lib/materials/node-order";
import { FIELD_LABEL, MATERIAL_TYPE_META } from "../material-ui";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import MaterialBanner from "../material-banner";

const availableTypes: { label: MaterialTypeCaptions, value: MaterialType }[] = [

    { label: materialTypeCaptions.readonlys, value: "readonlys" },
    { label: materialTypeCaptions.playables, value: "playables" },
    { label: materialTypeCaptions.externals, value: "externals" },
    { label: materialTypeCaptions.memos, value: "memos" },

]

/** The line of a Figma form field (`Input / …`: 41px, 20px text, a line below, 2.24% inset). */
const FIELD_LINE = "flex h-[41px] w-full items-center justify-between gap-3 border-b border-[#2c1826] px-[2.24%] text-left text-[20px] leading-normal font-medium text-white";

type Props = {
    /** File queued by drag & drop / multi-select; fixed for this item */
    queuedFile?: File;
    /** Type grinote detected from the file */
    detectedType?: MaterialType | null;
    defaultValues: MaterialCreateFormInput;
    /** the project, for the label suggestions */
    projectId: string;
    nodes: PickerNode[];
    defaultNodeIds: string[];
    submitLabel: string;
    /** why the last save of this item failed (Figma `UploadRejected` banner) */
    saveError?: string;
    onSubmit: ( data: MaterialCreateFormOutput, node_ids: string[] ) => void | Promise<void>;
}

/** Details form for one material in the create queue (Figma `Panel / MaterialDetails`): the scrolling fields and the confirm button under them. */
const MaterialCreateForm = ( { queuedFile, detectedType, defaultValues, projectId, nodes, defaultNodeIds, submitLabel, saveError, onSubmit }: Props ) => {

    const form = useForm<MaterialCreateFormInput, unknown, MaterialCreateFormOutput>({

        resolver: zodResolver( materialCreateFormSchema ),
        defaultValues,
        shouldUnregister: true

    })

    const { control, formState: { isSubmitting }, handleSubmit, resetField, setError } = form;

    const type = useWatch( { control, name: "type" } );
    const link = useWatch( { control, name: "link" } );
    const file = useWatch( { control, name: "file" } );

    const [ nodeIds, setNodeIds ] = useState<Set<string>>( new Set( defaultNodeIds ) );
    const [ isSelectOpen, setIsSelectOpen ] = useState<boolean>(false);
    const [ tasksOpen, setTasksOpen ] = useState( false );
    const fileInputRef = useRef<HTMLInputElement>(null);

    const showFile = type === "readonlys" || type === "playables"
    const showLink = type === "playables" || type === "externals"

    // names of the linked tasks (the dialog below picks them)
    const taskNames = useMemo( () => orderNodesByTree( nodes.filter( n => !n.isRoot ) ).filter( n => nodeIds.has( n.id ) ).map( n => n.task_name ), [ nodes, nodeIds ] );

    const submit: SubmitHandler<MaterialCreateFormOutput> = async ( data ) => {

        if( data.file && detectMaterialType( data.file ) !== data.type ) {
            setError( "file", { message: `このファイルは「${materialTypeCaptions[data.type]}」として保存できません` } );
            return;
        }

        await onSubmit( data, [ ...nodeIds ] );

    }

    const toggleNode = ( id: string, checked: boolean ) => setNodeIds( prev => {
        const next = new Set( prev );
        if( checked ) next.add( id ); else next.delete( id );
        return next;
    } );

    return (
        <FormProvider {...form}>
            <form onSubmit={handleSubmit(submit)} className="flex min-h-0 flex-1 flex-col gap-[18px]">

                <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                    { saveError && <MaterialBanner tone="error" title="アップロードできませんでした"> { saveError } </MaterialBanner> }

                    {/* type */}
                    <Controller
                        name="type"
                        control={control}
                        render={ ( { field, fieldState } ) => (
                            <Field data-invalid={fieldState.invalid} className="gap-1.5">
                                <FieldLabel htmlFor="material-create-type" onClick={() => setIsSelectOpen(true)} className={FIELD_LABEL}> タイプ </FieldLabel>
                                <Select
                                    open={isSelectOpen}
                                    onOpenChange={setIsSelectOpen}
                                    name={field.name}
                                    value={field.value ?? ""}
                                    onValueChange={value => {
                                        field.onChange( value );
                                        // keep the queued file when switching between file types
                                        if( queuedFile ) resetField( "file", { defaultValue: ( value === "readonlys" || value === "playables" ) ? queuedFile : undefined } );
                                    }}
                                    disabled={field.disabled}
                                    items={availableTypes}>
                                    <SelectTrigger id="material-create-type" className={cn( FIELD_LINE, "h-[41px] rounded-none border-0 border-b bg-transparent py-0 pr-[2.24%] pl-[2.24%] text-[20px] data-[size=default]:h-[41px]" )}>
                                        <SelectValue placeholder="-- 選んでください --"/>
                                    </SelectTrigger>
                                    {/* Figma `Select / Materials / Type`: two lines per type */}
                                    <SelectContent side="bottom" alignItemWithTrigger={false} sideOffset={4} className="rounded-none border border-field/45 shadow-[0_10px_12px_#00000073]">
                                        {availableTypes.map((item) => (
                                            <SelectItem key={item.value} value={item.value} className="px-[18px] py-3">
                                                <span className="flex flex-col items-start gap-[3px] text-left leading-normal">
                                                    <span className="text-[15px]">{item.label}</span>
                                                    <span className="text-[12px] font-normal text-white/55">{ MATERIAL_TYPE_META[ item.value ].hint }</span>
                                                </span>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                { detectedType && (
                                    <FieldDescription className="flex items-center gap-1 text-white/60">
                                        <Sparkles size={12}/> 自動判定: { materialTypeCaptions[detectedType] }{ detectedType !== type && "（手動で変更済み）" }
                                    </FieldDescription>
                                ) }
                                { fieldState.invalid && (
                                    <FieldError errors={[fieldState.error]} />
                                )}
                            </Field>
                        )}
                    />

                    <MaterialCommonFields idPrefix="material-create" projectId={projectId} variant="page"/>

                    {/* file */}
                    { showFile && (

                        <Controller
                            name="file"
                            control={control}
                            render={ ( { field, fieldState } ) => (
                                <Field data-invalid={fieldState.invalid} className="gap-1.5">
                                    <FieldLabel htmlFor="material-create-file" className={FIELD_LABEL}> ファイル </FieldLabel>

                                    { queuedFile
                                        ? <p className={cn( FIELD_LINE, "justify-start" )}> <span className="truncate">{ queuedFile.name }</span> </p>
                                        : (
                                            <div className={cn( FIELD_LINE, link && "opacity-50" )}>
                                                <button type="button" disabled={!!link} onClick={() => fileInputRef.current?.click()} className={cn( "min-w-0 flex-1 cursor-pointer truncate text-left outline-none focus-visible:underline disabled:cursor-default", !file && "text-white/20" )}>
                                                    { file ? file.name : "ファイルを選ぶ…" }
                                                </button>
                                                { file
                                                    ? <button type="button" aria-label="ファイルを外す" onClick={() => {
                                                        resetField("file", { defaultValue: undefined })
                                                        if( fileInputRef.current ) fileInputRef.current.value = ""
                                                    }} className="cursor-pointer text-white outline-none focus-visible:ring-2 focus-visible:ring-ring"><X size={24}/></button>
                                                    : <Upload size={24} aria-hidden/> }
                                                <Input
                                                    disabled={!!link}
                                                    ref={e => { field.ref(e); fileInputRef.current = e}}
                                                    name={field.name}
                                                    onBlur={field.onBlur}
                                                    onChange={(event) => field.onChange(event.target.files?.[0])}
                                                    type="file" id="material-create-file" autoComplete="off" className="sr-only" tabIndex={-1}
                                                    accept={type === "playables" ? "audio/*, video/*" : "image/*, application/pdf"}/>
                                            </div>
                                        ) }

                                    <FieldDescription className="text-white/60">
                                        { type === "playables" ? "* 動画やオーディオファイルだけアップしてください" : "* 写真やPDFファイルだけアップしてください"}
                                    </FieldDescription>

                                    { fieldState.invalid && (
                                        <FieldError errors={[fieldState.error]} />
                                    )}
                                </Field>
                            )}
                        />

                    ) }

                    {/* link */}
                    { showLink && !( queuedFile && type === "playables" ) && (

                        <Controller
                            name="link"
                            control={control}
                            disabled={!!file}
                            render={ ( { field, fieldState } ) => (
                                <Field data-invalid={fieldState.invalid} className="gap-1.5">
                                    <FieldLabel htmlFor="material-create-link" className={FIELD_LABEL}> リンク </FieldLabel>
                                    <Input { ...field } value={field.value ?? ""} id="material-create-link" aria-invalid={fieldState.invalid} placeholder="https://..." autoComplete="off"
                                        className="h-[41px] rounded-none border-0 border-b border-[#2c1826] bg-transparent px-[2.24%] text-[20px] leading-normal font-medium text-white placeholder:text-white/20 focus-visible:border-teal focus-visible:ring-0 md:text-[20px]" />
                                    { fieldState.invalid && (
                                        <FieldError errors={[fieldState.error]} />
                                    )}
                                </Field>
                            )}
                        />

                    ) }

                    {/* linked tasks (Figma `Field / LinkedTasks`) */}
                    <Field className="gap-1.5">
                        <FieldLabel className={FIELD_LABEL}> リンクするタスク（任意・{nodeIds.size}件） </FieldLabel>
                        <div className={cn( FIELD_LINE, "cursor-pointer" )} role="button" tabIndex={0} onClick={() => setTasksOpen( true )} onKeyDown={e => { if( e.key === "Enter" || e.key === " " ) { e.preventDefault(); setTasksOpen( true ); } }}>
                            <span className={cn( "min-w-0 flex-1 truncate", taskNames.length === 0 && "text-white/20" )}> { taskNames.length > 0 ? taskNames.join( "、" ) : "タスクを選ぶ..." } </span>
                            <span className="shrink-0 text-[16px] underline underline-offset-2"> ツリーから選ぶ </span>
                        </div>
                    </Field>

                </div>

                <button disabled={isSubmitting} type="submit" className="flex h-[29px] w-full shrink-0 cursor-pointer items-center justify-center bg-dark text-[12px] leading-normal font-medium text-white outline-none hover:brightness-125 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-60"> { submitLabel } </button>

                <Dialog open={tasksOpen} onOpenChange={setTasksOpen}>
                    <DialogContent showCloseButton={false} className="flex flex-col gap-2.5 border border-field bg-popover p-[18px] ring-0 sm:max-w-[520px]">
                        <DialogHeader className="gap-2.5">
                            <DialogTitle className="text-[22px] leading-[33px] font-bold"> タスクにリンク </DialogTitle>
                            <DialogDescription className="text-[15px] leading-[23px] font-normal text-white"> リンクするタスクを選んでください（{nodeIds.size}件選択中） </DialogDescription>
                        </DialogHeader>
                        <NodeChecklist nodes={nodes} selected={nodeIds} onToggle={toggleNode} />
                        <DialogFooter className="flex-row justify-end gap-[9px]">
                            <Button type="button" onClick={() => setTasksOpen( false )} className="h-9 rounded-lg bg-teal px-2.5 text-[14px] font-semibold text-white hover:brightness-110"> 完了 </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

            </form>
        </FormProvider>
    )
}

export default MaterialCreateForm
