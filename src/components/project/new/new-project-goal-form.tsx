"use client";

import { handleGoalDef } from "@/app/project/new/clientActions";
import { isLoadingAtom } from "@/components/miscellaneous/loading-overlay";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAtom } from "jotai";
import { Controller, useForm } from "react-hook-form"
import z from "zod/v4"

export const newProjectGoalFormSchema = z.object({

    goal: z.string().trim().min(1, "叶えたい夢を入力してください").max(4000, "夢は4000文字以内で入力してください")

})

const NewProjectGoalForm = () => {

    const form = useForm<z.infer<typeof newProjectGoalFormSchema>>({

        resolver: zodResolver( newProjectGoalFormSchema ),
        defaultValues: {

            goal: ""

        }

    })

    const [ isLoading, setIsLoading ] = useAtom(isLoadingAtom)

    return (
        <Card className="w-full sm:max-w-md">

            <CardHeader>
                <CardTitle>どんな夢を叶えたいですか？</CardTitle>
                <p className="text-sm text-muted-foreground">今すぐ叶えられるかは気にせず、挑戦したいことを自由に書いてみましょう。次に、取り組みやすい一歩に分けていきます。</p>
            </CardHeader>

            <CardContent>

                <form id="new-project-goal-form" onSubmit={form.handleSubmit( data => { setIsLoading( true ); return handleGoalDef(data); })}>

                    <FieldGroup>
                        <Controller
                            name="goal"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <Field data-invalid={fieldState.invalid}>
                                    <Textarea {...field} id="new-project-goal-form-goal" aria-label="叶えたい夢" aria-invalid={fieldState.invalid} maxLength={4000} placeholder="例：自分で作ったアニメーションを映画祭で上映したい" />
                                    { fieldState.invalid && (
                                        <FieldError errors={[fieldState.error]} />
                                    )}
                                </Field>
                            )}
                        />
                    </FieldGroup>

                </form>

            </CardContent>

            <CardFooter>
                <Button type="submit" form="new-project-goal-form" className="w-full" disabled={!!isLoading}> { isLoading ? "送信中..." : "次へ" } </Button>
            </CardFooter>

        </Card>
    )
}

export default NewProjectGoalForm
