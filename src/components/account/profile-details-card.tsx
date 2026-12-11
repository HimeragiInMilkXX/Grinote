"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { updateProfileDetails } from "@/app/account/serverActions";
import { ACCOUNT_CONFIG } from "@/lib/account/config";
import { todayInTokyo } from "@/lib/account/rules";
import { GENDER_OPTIONS, profileDetailsSchema, type ProfileDetailsValues } from "@/lib/account/schemas";
import { Button } from "../ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "../ui/field";
import { DatePicker } from "../ui/date-picker";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { AccountSection, useActionMessage } from "./account-section";

export default function ProfileDetailsCard( { defaults }: { defaults: ProfileDetailsValues } ) {

    const router = useRouter();
    const today = useMemo( () => todayInTokyo(), [] );
    const { setResult, node } = useActionMessage();

    const form = useForm<ProfileDetailsValues>( {
        resolver: zodResolver( profileDetailsSchema( today ) ),
        values: defaults,
    } );

    const { isSubmitting, isDirty } = form.formState;
    const gender = form.watch( "gender" );
    const bio = form.watch( "bio" );

    async function onSubmit( data: ProfileDetailsValues ) {

        const result = await updateProfileDetails( data );
        setResult( result );
        if( result.ok ) router.refresh();

    }

    return (

        <AccountSection title="プロフィール" description="いつでも変更できます。">

            <form onSubmit={form.handleSubmit( onSubmit )}>
                <FieldGroup>

                    <Controller name="gender" control={form.control} render={ ( { field } ) => (
                        <Field>
                            <FieldLabel htmlFor="account-gender"> 性別 </FieldLabel>
                            <Select items={GENDER_OPTIONS} value={field.value} onValueChange={v => { if( typeof v === "string" ) field.onChange( v ); }}>
                                <SelectTrigger id="account-gender" className="w-full">
                                    <SelectValue/>
                                </SelectTrigger>
                                <SelectContent>
                                    { GENDER_OPTIONS.map( o => <SelectItem key={o.value} value={o.value}> {o.label} </SelectItem> ) }
                                </SelectContent>
                            </Select>
                        </Field>
                    ) }/>

                    { gender === "custom" && (
                        <Controller name="genderCustom" control={form.control} render={ ( { field, fieldState } ) => (
                            <Field data-invalid={fieldState.invalid}>
                                <FieldLabel htmlFor="account-gender-custom"> 性別（自由入力） </FieldLabel>
                                <Input { ...field } id="account-gender-custom" maxLength={ACCOUNT_CONFIG.genderCustomMax} aria-invalid={fieldState.invalid}/>
                                { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                            </Field>
                        ) }/>
                    ) }

                    <Controller name="selfIdentity" control={form.control} render={ ( { field, fieldState } ) => (
                        <Field data-invalid={fieldState.invalid}>
                            <FieldLabel htmlFor="account-self-identity"> アイデンティティ（自己申告） </FieldLabel>
                            <Input { ...field } id="account-self-identity" maxLength={ACCOUNT_CONFIG.identityMax} placeholder="例：香港人" autoComplete="off" aria-invalid={fieldState.invalid}/>
                            { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                        </Field>
                    ) }/>

                    <Controller name="bio" control={form.control} render={ ( { field, fieldState } ) => (
                        <Field data-invalid={fieldState.invalid}>
                            <FieldLabel htmlFor="account-bio"> 自己紹介 </FieldLabel>
                            <Textarea { ...field } id="account-bio" rows={4} placeholder="あなたについて、ひとこと" aria-invalid={fieldState.invalid}/>
                            <p className={`text-right text-xs ${ bio.length > ACCOUNT_CONFIG.bioMax ? "text-destructive" : "text-muted-foreground" }`}>
                                { bio.length } / { ACCOUNT_CONFIG.bioMax }
                            </p>
                            { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                        </Field>
                    ) }/>

                    <Controller name="birthday" control={form.control} render={ ( { field, fieldState } ) => (
                        <Field data-invalid={fieldState.invalid}>
                            <FieldLabel htmlFor="account-birthday"> 誕生日 </FieldLabel>
                            <DatePicker id="account-birthday" value={field.value} onChange={field.onChange} min={ACCOUNT_CONFIG.birthdayMin} max={today} captionLayout="dropdown" clearable placeholder="誕生日を選択" aria-invalid={fieldState.invalid} className="w-fit min-w-48"/>
                            { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                        </Field>
                    ) }/>

                    <div className="flex justify-end">
                        <Button type="submit" disabled={!isDirty || isSubmitting}> { isSubmitting ? "保存中..." : "保存" } </Button>
                    </div>

                </FieldGroup>
            </form>

            {node}

        </AccountSection>

    );

}
