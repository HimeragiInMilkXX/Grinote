"use client";

import { handleGoalDef } from "@/app/project/new/clientActions";
import { getNewProjectValueAtomValue } from "@/atoms/new_project_atom";
import { ProjectScene } from "@/components/layout/trapezium-panel";
import { isLoadingAtom } from "@/components/miscellaneous/loading-overlay";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAtom } from "jotai";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import z from "zod/v4";
import { useWizardCancel, WizardCloseButton, WizardLogo } from "./wizard-chrome";

export const newProjectGoalFormSchema = z.object( {

    goal: z.string().trim().min( 1, "叶えたい夢を入力してください" ).max( 4000, "夢は4000文字以内で入力してください" ),

} );

/** Figma `Page / Setup / DefineGoal` (2009:8472): plain plum scene, single-line goal input, teal 次へ. */
const NewProjectGoalForm = () => {

    const form = useForm<z.infer<typeof newProjectGoalFormSchema>>( {
        resolver: zodResolver( newProjectGoalFormSchema ),
        defaultValues: { goal: "" },
    } );

    const [ isLoading, setIsLoading ] = useAtom( isLoadingAtom );

    // Prefill when returning via `< 前へ` from ChooseCharacter
    useEffect( () => {

        const saved = getNewProjectValueAtomValue().final_goal;
        if( saved && !form.getFieldState( "goal" ).isDirty ) form.setValue( "goal", saved );

    }, [ form ] );

    useEffect( () => () => setIsLoading( false ), [ setIsLoading ] );

    const onCancel = useWizardCancel( () => form.getValues( "goal" ).trim().length > 0 );

    return (
        <ProjectScene className="flex items-center justify-center px-6">

            <WizardLogo onClick={onCancel}/>
            <WizardCloseButton onClick={onCancel}/>

            <form
                id="new-project-goal-form"
                onSubmit={form.handleSubmit( data => { setIsLoading( true ); return handleGoalDef( data ); } )}
                className="flex w-full max-w-[clamp(22rem,35.05vw,42.0625rem)] flex-col items-center"
            >

                <h1 className="text-center text-[clamp(1.5rem,1.875vw,2.25rem)] leading-normal font-bold text-white">
                    どんな夢を叶えたいですか？
                </h1>

                <Controller
                    name="goal"
                    control={form.control}
                    render={ ( { field, fieldState } ) => (
                        <div className="mt-[clamp(1.25rem,2.78dvh,1.875rem)] w-full">
                            <Input
                                {...field}
                                id="new-project-goal-form-goal"
                                aria-label="叶えたい夢"
                                aria-invalid={fieldState.invalid}
                                maxLength={4000}
                                placeholder="例：自分で作ったアニメーションを映画祭で上映したい"
                                className="h-[clamp(3.25rem,5.93dvh,4rem)] w-full rounded-[12px] border-2 border-[#797979] bg-[#bd8bbc] px-5 text-[clamp(1rem,1.15vw,1.375rem)] font-medium text-white shadow-none placeholder:text-white/60 focus-visible:border-teal focus-visible:ring-2 focus-visible:ring-teal/40 aria-invalid:border-destructive dark:bg-[#bd8bbc] md:text-[clamp(1rem,1.15vw,1.375rem)]"
                            />
                            { fieldState.invalid && fieldState.error?.message && (
                                <p role="alert" className="mt-2 text-center text-sm font-medium text-destructive">
                                    {fieldState.error.message}
                                </p>
                            ) }
                        </div>
                    ) }
                />

                <Button
                    type="submit"
                    disabled={!!isLoading}
                    className="mt-[clamp(1.5rem,3.33dvh,2.25rem)] h-[clamp(2.75rem,4.63dvh,3.125rem)] w-[clamp(8rem,8.18vw,9.8125rem)] rounded-[12px] bg-teal text-[clamp(1.1rem,1.25vw,1.5rem)] font-semibold text-white hover:bg-teal/90"
                >
                    { isLoading ? "送信中..." : "次へ" }
                </Button>

            </form>

        </ProjectScene>
    );

};

export default NewProjectGoalForm;
