"use client"

import { handleCreateProject, handleDetailsDef } from "@/app/project/new/clientActions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod/v4"

import { DurationField } from "@/components/ui/duration-field";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { redirect } from "next/navigation";
import { toast } from "sonner";
import { useEffect, useRef, useState } from "react";
import { getNewProjectValueAtomValue } from "@/atoms/new_project_atom";
import { addDays, addWeeks, format } from "date-fns";
import { useSetAtom } from "jotai";
import { isLoadingAtom } from "@/components/miscellaneous/loading-overlay";
import { WEEKDAYS, normalizeWorkDays } from "@/lib/projects/work-days";
import { PROJECT_COLOR_KEYS, type ProjectColor } from "@/lib/projects/colors";
import ProjectColorPicker from "@/components/project/project-color-picker";


export const newProjectDetailsFormSchema = z.object({

    name: z.string().min( 1, "プロジェクト名を入力してください" ),
    character_given_name: z.string().max( 20, "キャラクターネームは20文字以内で入力してください" ),

    daily_time_goal: z.object({

        hours: z.number().min(0).max(10),
        minutes: z.number().min(0).max(59),
        seconds: z.number().min(0).max(59)

        }).refine(
            val => ( val.hours > 0 || val.minutes > 0 || val.seconds > 0 ) && val.hours * 3600 + val.minutes * 60 + val.seconds >= 120,
            { message: "2分以上の時間を指定してください" }
        ).nonoptional(),

    achieve_date_goal: z.coerce
        .date({
            message: "有効な日付を選んでください",
        })
        .refine(
            (selectedDate) => {

                const minAllowedDate = new Date();
                minAllowedDate.setHours(0, 0, 0, 0);

                minAllowedDate.setDate(minAllowedDate.getDate() + 14);

                return selectedDate >= minAllowedDate;
            },
            {
                message: "達成日は今日から14日以上先にしてください",
            }
        ).nonoptional(),

    description: z.string().optional(),
    work_days: z.array(z.number()).min(1, { message: "頑張りたい曜日を1つ以上選んでください" } ).nonoptional(),
    color: z.enum( PROJECT_COLOR_KEYS, { message: "カラーを選んでください" } )

})

const NewProjectDetailsForm = ( { defaultColor }: { defaultColor: ProjectColor } ) => {

    const form = useForm({

        resolver: zodResolver(newProjectDetailsFormSchema),

        defaultValues: {
            name: "",
            character_given_name: "",
            daily_time_goal: { hours: 0, minutes: 0, seconds: 0 },
            achieve_date_goal: format(addWeeks( new Date(), 2 ), 'yyyy-MM-dd'),
            work_days: [],
            description: "",
            color: defaultColor
        }

    })

    const { isSubmitting } = form.formState;

    // The picked character's catalog name: prefilled and used when the field is left empty.
    // Read after mount: the atom lives in the browser only.
    const [ catalogName, setCatalogName ] = useState<string | undefined>( undefined );

    useEffect( () => {

        const name = getNewProjectValueAtomValue().character_name?.trim();

        if( !name ) return;

        setCatalogName( name );

        if( !form.getFieldState( "character_given_name" ).isDirty && !form.getValues( "character_given_name" ) ) {
            form.setValue( "character_given_name", name );
        }

    }, [ form ] )

    const setIsLoading = useSetAtom( isLoadingAtom )

    const createRequest = useRef<{ key: string; id: string } | null>(null);

    async function onSubmit( data: z.infer<typeof newProjectDetailsFormSchema> ) {

        const givenName = data.character_given_name.trim() || catalogName;

        if( !givenName ) {

            form.setError( "character_given_name", { message: "キャラクターネームを入力してください" } );
            return;

        }

        setIsLoading( true )

        const details = { ...data, character_given_name: givenName };
        const key = JSON.stringify(details);
        if (createRequest.current?.key !== key) createRequest.current = { key, id: crypto.randomUUID() };
        let projectId: string;
        try {
            await handleDetailsDef(details);
            projectId = (await handleCreateProject(createRequest.current.id)).id;
        } catch (error) {
            if (error && typeof error === "object" && "digest" in error && String(error.digest).startsWith("NEXT_REDIRECT")) throw error;
            setIsLoading(false);
            toast.error("プロジェクトを作成できませんでした。もう一度お試しください。");
            return;
        }
        redirect(`/project/new/complete?projectId=${projectId}`)

    }

    return (

        <Card className="w-full sm:max-w-md">

            <CardHeader>
                <CardTitle> プロジェクト詳細 </CardTitle>
            </CardHeader>

            <CardContent>
                <form id="new-project-details-form" onSubmit={form.handleSubmit(onSubmit)}>
                    <FieldGroup>

                        {/* Project Name */}
                        <Controller
                            name="name"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <Field data-invalid={fieldState.invalid}>
                                    <FieldLabel htmlFor="new-project-details-form-name"> プロジェクト名 </FieldLabel>
                                    <Input { ...field } id="new-project-details-form-name" aria-invalid={fieldState.invalid} placeholder="これを達成するぞ！" autoComplete="off" />
                                    { fieldState.invalid && (
                                        <FieldError errors={[fieldState.error]} />
                                    )}
                                </Field>
                            )}
                        />

                        {/* Character Name */}
                        <Controller
                            name="character_given_name"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <Field data-invalid={fieldState.invalid}>
                                    <FieldLabel htmlFor="new-project-details-form-character-given-name"> キャラクターネーム </FieldLabel>
                                    <Input { ...field } id="new-project-details-form-character-given-name" aria-invalid={fieldState.invalid} placeholder={ catalogName ?? "いい名前を付けよう！" } autoComplete="off" />
                                    { fieldState.invalid && (
                                        <FieldError errors={[fieldState.error]} />
                                    )}
                                </Field>
                            )}
                        />

                        {/* Daily Time Goal */}
                        <Controller
                            name="daily_time_goal"
                            control={form.control}
                            render={({ field, fieldState }) => (
                                <Field data-invalid={fieldState.invalid}>
                                    <FieldLabel htmlFor="new-project-details-form-daily-time-goal"> 目標時間（毎日） </FieldLabel>
                                    <DurationField
                                        id="new-project-details-form-daily-time-goal"
                                        value={field.value}
                                        onChange={field.onChange}
                                        maxHours={10}
                                        aria-invalid={fieldState.invalid}
                                    />
                                    {fieldState.invalid && (
                                        <FieldError errors={[fieldState.error]} />
                                    )}
                                </Field>
                            )}
                        />

                        {/* Achieve Date Goal */}
                        <Controller
                            name="achieve_date_goal"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <Field data-invalid={fieldState.invalid}>
                                    <FieldLabel htmlFor="new-project-details-form-achieve-date-goal"> 達成日時 </FieldLabel>
                                    <DatePicker id="new-project-details-form-achieve-date-goal" value={field.value == null ? "" : String(field.value)} onChange={field.onChange} min={format( addDays( new Date(), 14 ), "yyyy-MM-dd" )} aria-invalid={fieldState.invalid} placeholder="いつ頃目標を達成したい？" />
                                    { fieldState.invalid && (
                                        <FieldError errors={[fieldState.error]} />
                                    )}
                                </Field>
                            )}
                        />

                        {/* Description */}
                        <Controller
                            name="description"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <Field data-invalid={fieldState.invalid}>
                                    <FieldLabel htmlFor="new-project-details-form-description"> 説明（選択） </FieldLabel>
                                    <Textarea className="max-h-[16vh]" {...field} id="new-project-details-form-description" aria-invalid={fieldState.invalid} placeholder="説明入れたほうがわかりやすい！" autoComplete="off" />
                                    { fieldState.invalid && (
                                        <FieldError errors={[fieldState.error]} />
                                    )}
                                </Field>
                            )}
                        />

                        {/* Work Days */}
                        <Controller
                            name="work_days"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <Field data-invalid={fieldState.invalid}>

                                    <div className="flex items-center justify-between gap-2">

                                        <FieldLabel> 週間目標（曜日） </FieldLabel>

                                        <div className="flex gap-1">
                                            <Button type="button" variant="ghost" size="xs" onClick={ () => field.onChange( normalizeWorkDays( WEEKDAYS.map( day => day.value ) ) ) }> すべて選択 </Button>
                                            <Button type="button" variant="ghost" size="xs" onClick={ () => field.onChange( [] ) }> 選択解除 </Button>
                                        </div>

                                    </div>
                                    <FieldDescription> ＊頑張りたい曜日を選びましょう </FieldDescription>

                                    <div className="flex flex-wrap gap-4">

                                        { WEEKDAYS.map( day => (

                                            <label key={day.value} htmlFor={`new-project-details-work-day-${day.value}`} className="flex items-center gap-2 cursor-pointer">

                                                <Checkbox

                                                    id={`new-project-details-work-day-${day.value}`}
                                                    checked={ field.value?.includes( day.value ) }
                                                    onCheckedChange={ checked => {

                                                        const current = field.value ?? []
                                                        field.onChange( checked ? [ ...current, day.value ] : current.filter( v => v !== day.value ) )

                                                    }}

                                                />

                                                <span className="text-sm"> {day.label} </span>

                                            </label>

                                        ))}

                                    </div>

                                    {fieldState.invalid && (
                                        <FieldError errors={[fieldState.error]} />
                                    )}

                                </Field>
                            )}
                        />

                        {/* Color */}
                        <Controller
                            name="color"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <Field data-invalid={fieldState.invalid}>
                                    <FieldLabel id="new-project-details-form-color-label"> カラー </FieldLabel>
                                    <FieldDescription> ＊カレンダーでプロジェクトを見分けるための色です </FieldDescription>
                                    <ProjectColorPicker value={field.value} onChange={field.onChange} aria-labelledby="new-project-details-form-color-label" aria-invalid={fieldState.invalid}/>
                                    {fieldState.invalid && (
                                        <FieldError errors={[fieldState.error]} />
                                    )}
                                </Field>
                            )}
                        />

                    </FieldGroup>
                </form>
            </CardContent>

            <CardFooter>
                <Button type="submit" form="new-project-details-form" className="w-full" disabled={isSubmitting}> { isSubmitting ? "送信中..." : "次へ" } </Button>
            </CardFooter>

        </Card>

    )
}

export default NewProjectDetailsForm
