"use client"

import { useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { HexAlphaColorPicker } from "react-colorful";
import { z } from "zod/v4";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import PopoverSimplfied from "@/components/miscellaneous/popover";
import { cn } from "@/lib/utils";
import LabelCombobox from "./label-combobox";
import { FIELD_LABEL } from "./material-ui";

/** Fields shared by the material create and edit forms. */
export const materialBaseFields = {

    label: z.string().optional(),
    color: z.string().optional(),
    name: z.string().nonempty( "マテリアル名を入力してください" ),
    description: z.string().optional(),

}

type MaterialCommonFieldValues = {

    name: string;
    description?: string;
    label?: string;
    color?: string;

}

/**
 * `dialog`: the 14px fields of the edit dialog (Figma `Dialog / EditMaterial`: `selected` boxes, 5px corners).
 * `page`: the borderless fields with a bottom line of the new-material page (Figma `Field / …`, 41px, 20px text).
 */
export type MaterialFieldsVariant = "dialog" | "page";

const STYLES = {

    dialog: {
        field: "gap-2.5",
        label: "text-[14px] leading-[21px] font-medium text-white",
        input: "h-auto rounded-[5px] border-0 bg-selected p-2.5 text-[14px] leading-[21px] font-medium text-white placeholder:text-white/40 focus-visible:ring-2 md:text-[14px]",
        textarea: "min-h-16 rounded-[5px] border-0 bg-selected p-2.5 text-[14px] leading-[21px] font-medium text-white placeholder:text-white/40 focus-visible:ring-2 md:text-[14px]",
        combobox: "h-auto rounded-[5px] border-0 bg-selected dark:bg-selected [&_input]:h-auto [&_input]:p-2.5 [&_input]:text-[14px] [&_input]:leading-[21px] [&_input]:font-medium",
        swatch: "size-6 rounded-[4px] border border-white/30",
        colorRow: "gap-3",
    },

    page: {
        field: "gap-1.5",
        label: FIELD_LABEL,
        input: "h-[41px] rounded-none border-0 border-b border-[#2c1826] bg-transparent px-[2.24%] text-[20px] leading-normal font-medium text-white placeholder:text-white/20 focus-visible:border-teal focus-visible:ring-0 md:text-[20px]",
        textarea: "min-h-[87px] resize-none rounded-none border-0 border-b border-[#2c1826] bg-transparent px-[2.24%] py-[5px] text-[20px] leading-normal font-medium text-white placeholder:text-white/20 focus-visible:border-teal focus-visible:ring-0 md:text-[20px]",
        combobox: "h-[41px] rounded-none border-0 border-b border-[#2c1826] bg-transparent dark:bg-transparent has-[[data-slot=input-group-control]:focus-visible]:ring-0 [&_input]:h-full [&_input]:px-[2.24%] [&_input]:text-[20px] [&_input]:font-medium [&_input]:text-white",
        swatch: "h-6 w-[99px] border border-surface-dark",
        colorRow: "gap-3",
    },

} as const;

/**
 * Name / description / label / color inputs used by both material forms.
 * Must be rendered inside a react-hook-form `FormProvider`.
 */
const MaterialCommonFields = ( { idPrefix, projectId, variant = "dialog" }: { idPrefix: string, projectId: string, variant?: MaterialFieldsVariant } ) => {

    const { control } = useFormContext<MaterialCommonFieldValues>();
    const [ isColorOpen, setIsColorOpen ] = useState<boolean>(false);

    const s = STYLES[ variant ];

    return (
        <>
            {/* name */}
            <Controller
                name="name"
                control={control}
                render={ ( { field, fieldState } ) => (
                    <Field data-invalid={fieldState.invalid} className={s.field}>
                        <FieldLabel htmlFor={`${idPrefix}-name`} className={s.label}> マテリアル名 </FieldLabel>
                        <Input { ...field } id={`${idPrefix}-name`} aria-invalid={fieldState.invalid} placeholder="マテリアル名" autoComplete="off" className={s.input} />
                        { fieldState.invalid && <FieldError errors={[fieldState.error]} /> }
                    </Field>
                )}
            />

            {/* description */}
            <Controller
                name="description"
                control={control}
                render={ ( { field, fieldState } ) => (
                    <Field data-invalid={fieldState.invalid} className={s.field}>
                        <FieldLabel htmlFor={`${idPrefix}-description`} className={s.label}> 説明（選択） </FieldLabel>
                        <Textarea className={cn( "max-h-[10vh]", s.textarea )} { ...field } id={`${idPrefix}-description`} aria-invalid={fieldState.invalid} placeholder="説明入れたほうがわかりやすい！" autoComplete="off" />
                        { fieldState.invalid && <FieldError errors={[fieldState.error]} /> }
                    </Field>
                )}
            />

            {/* label */}
            <Controller
                name="label"
                control={control}
                render={ ( { field, fieldState } ) => (
                    <Field data-invalid={fieldState.invalid} className={s.field}>
                        <FieldLabel htmlFor={`${idPrefix}-label`} className={s.label}> ラベル・カテゴリ </FieldLabel>
                        <LabelCombobox projectId={projectId} id={`${idPrefix}-label`} value={field.value ?? ""} onChange={field.onChange} invalid={fieldState.invalid} className={s.combobox}/>
                        { fieldState.invalid && <FieldError errors={[fieldState.error]} /> }
                    </Field>
                )}
            />

            {/* color */}
            <Controller
                name="color"
                control={control}
                render={ ( { field, fieldState } ) => (
                    <Field data-invalid={fieldState.invalid} className={s.field}>
                        <FieldLabel htmlFor={`${idPrefix}-color`} onClick={() => setIsColorOpen(true)} className={s.label}> 代表色 </FieldLabel>

                        { variant === "page" ? (

                            // Figma `Input / Color`: the 99px swatch (opens the picker) and the hex code
                            <div className={cn( "flex h-[41px] items-center border-b border-[#2c1826] px-[2.24%]", s.colorRow )}>

                                <PopoverSimplfied
                                    props={{ open: isColorOpen, onOpenChange: setIsColorOpen }}
                                    trigger={<button type="button" aria-label="色を選ぶ" className={cn( "shrink-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring", s.swatch )} style={{ backgroundColor: field.value || "#000000" }}/>}
                                    content={<HexAlphaColorPicker color={field.value} onChange={field.onChange}/>}
                                />

                                <Input { ...field } id={`${idPrefix}-color`} type="text" aria-invalid={fieldState.invalid} placeholder="#FFFFFF" autoComplete="off" className="h-full w-32 rounded-none border-0 bg-transparent px-0 text-[20px] font-medium text-white focus-visible:ring-0 md:text-[20px]" />

                            </div>

                        ) : (

                            <div className="relative">

                                <Input { ...field } id={`${idPrefix}-color`} type="text" aria-invalid={fieldState.invalid} placeholder="#FFFFFF" autoComplete="off" className={s.input} />
                                <PopoverSimplfied

                                    props={{ open: isColorOpen, onOpenChange: setIsColorOpen }}

                                    trigger={<button type="button" aria-label="色を選ぶ" style={{ backgroundColor: field.value }} className={cn( "absolute top-1/2 right-3 aspect-square -translate-y-1/2 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring", s.swatch )}/>}

                                    content={<HexAlphaColorPicker color={field.value} onChange={field.onChange}/>}

                                />

                            </div>

                        ) }

                        { fieldState.invalid && <FieldError errors={[fieldState.error]} /> }
                    </Field>
                )}
            />
        </>
    )
}

export default MaterialCommonFields
