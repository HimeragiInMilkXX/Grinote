"use client"

import { SubmitHandler, useFormContext } from "react-hook-form"
import { MaterialEditFormInput, MaterialEditFormOutput } from "./material-edit-panel"
import { Button } from "@/components/ui/button";
import MaterialCommonFields from "../material-common-fields";

/** Figma `Dialog / EditMaterial`: the fields 10px apart and キャンセル / 保存 on the right (36px, 8px corners). */
const MaterialEditForm = ( { onSubmit, onCancel, projectId }: { onSubmit: SubmitHandler<MaterialEditFormOutput>, onCancel: () => void, projectId: string } ) => {

    const { formState: { isSubmitting }, handleSubmit } = useFormContext<MaterialEditFormInput, unknown, MaterialEditFormOutput>();

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-2.5">

            <MaterialCommonFields idPrefix="material-edit" projectId={projectId}/>

            <div className="flex justify-end gap-[9px]">
                <Button type="button" variant="ghost" onClick={onCancel} className="h-9 rounded-lg px-2.5 text-[14px] font-semibold text-white"> キャンセル </Button>
                <Button disabled={isSubmitting} type="submit" className="h-9 rounded-lg bg-teal px-2.5 text-[14px] font-semibold text-white hover:brightness-110"> 保存 </Button>
            </div>

        </form>
    )
}

export default MaterialEditForm
