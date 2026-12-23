"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { updateProfileDetails } from "@/app/account/serverActions";
import { ACCOUNT_CONFIG } from "@/lib/account/config";
import { todayInTokyo } from "@/lib/account/rules";
import { GENDER_OPTIONS, profileDetailsSchema, type ProfileDetailsValues } from "@/lib/account/schemas";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "../ui/field";
import { DatePicker } from "../ui/date-picker";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { AccountSection, PANEL_BUTTON, useActionMessage } from "./account-section";

const FORM_ID = "account-profile-form";
const LABEL = "text-[clamp(0.875rem,0.83vw,1rem)] font-medium text-white";
/** Flat fields of the profile panel (Figma: 27% `field` tint, 45px). */
const CONTROL = "h-[clamp(2.5rem,2.34vw,2.8125rem)] w-full rounded-none border-0 bg-field/27 px-[clamp(0.75rem,0.92vw,1.1rem)] text-[clamp(0.875rem,0.83vw,1rem)] font-medium placeholder:text-white/30 md:text-[clamp(0.875rem,0.83vw,1rem)] aria-invalid:border-0 aria-invalid:ring-0";

/** The profile panel scrolls inside itself when the window is short (Q22 A1). */
export default function ProfileDetailsCard( { defaults, className }: { defaults: ProfileDetailsValues; className?: string } ) {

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

        <AccountSection
            title="プロフィール"
            className={cn( "overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className )}
            action={
                <Button type="submit" form={FORM_ID} className={`${PANEL_BUTTON} px-[clamp(2rem,2.6vw,3.125rem)] text-[clamp(0.875rem,0.83vw,1rem)]`} disabled={!isDirty || isSubmitting}>
                    { isSubmitting ? "保存中..." : "保存" }
                </Button>
            }
        >

            <form id={FORM_ID} onSubmit={form.handleSubmit( onSubmit )}>
                <FieldGroup className="gap-[clamp(0.75rem,0.9vw,1.1rem)]">

                    <Controller name="gender" control={form.control} render={ ( { field } ) => (
                        <Field className="gap-[clamp(0.5rem,0.78vw,0.9375rem)]">
                            <FieldLabel htmlFor="account-gender" className={LABEL}> 性別 </FieldLabel>
                            <Select items={GENDER_OPTIONS} value={field.value} onValueChange={v => { if( typeof v === "string" ) field.onChange( v ); }}>
                                <SelectTrigger id="account-gender" className={CONTROL}>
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
                            <Field data-invalid={fieldState.invalid} className="gap-[clamp(0.5rem,0.78vw,0.9375rem)] data-[invalid=true]:text-foreground">
                                <FieldLabel htmlFor="account-gender-custom" className={LABEL}> 性別（自由入力） </FieldLabel>
                                <Input { ...field } id="account-gender-custom" className={CONTROL} placeholder="入力してください" maxLength={ACCOUNT_CONFIG.genderCustomMax} aria-invalid={fieldState.invalid}/>
                                { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                            </Field>
                        ) }/>
                    ) }

                    <Controller name="bio" control={form.control} render={ ( { field, fieldState } ) => (
                        <Field data-invalid={fieldState.invalid} className="gap-[clamp(0.5rem,0.78vw,0.9375rem)] data-[invalid=true]:text-foreground">
                            <FieldLabel htmlFor="account-bio" className={LABEL}> 自己紹介 </FieldLabel>
                            <Textarea { ...field } id="account-bio" rows={4} className={cn( CONTROL, "h-auto min-h-[clamp(6rem,6.63vw,8rem)] resize-none py-3" )} placeholder="あなたについて、ひとこと" aria-invalid={fieldState.invalid}/>
                            <p className={cn( "text-right text-[clamp(0.8125rem,0.83vw,1rem)] font-medium", bio.length > ACCOUNT_CONFIG.bioMax ? "text-destructive" : "text-white/37" )}>
                                { bio.length } / { ACCOUNT_CONFIG.bioMax }
                            </p>
                            { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                        </Field>
                    ) }/>

                    <Controller name="selfIdentity" control={form.control} render={ ( { field, fieldState } ) => (
                        <Field data-invalid={fieldState.invalid} className="gap-[clamp(0.5rem,0.78vw,0.9375rem)] data-[invalid=true]:text-foreground">
                            <FieldLabel htmlFor="account-self-identity" className={LABEL}> アイデンティティ（自己申告） </FieldLabel>
                            <Input { ...field } id="account-self-identity" className={CONTROL} maxLength={ACCOUNT_CONFIG.identityMax} placeholder="例：香港人" autoComplete="off" aria-invalid={fieldState.invalid}/>
                            { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                        </Field>
                    ) }/>

                    <Controller name="birthday" control={form.control} render={ ( { field, fieldState } ) => (
                        <Field data-invalid={fieldState.invalid} className="gap-[clamp(0.5rem,0.78vw,0.9375rem)] data-[invalid=true]:text-foreground">
                            <FieldLabel htmlFor="account-birthday" className={LABEL}> 誕生日 </FieldLabel>
                            <DatePicker id="account-birthday" value={field.value} onChange={field.onChange} min={ACCOUNT_CONFIG.birthdayMin} max={today} captionLayout="dropdown" clearable placeholder="誕生日を選択" aria-invalid={fieldState.invalid} className={cn( CONTROL, "justify-start" )}/>
                            { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                        </Field>
                    ) }/>

                </FieldGroup>
            </form>

            {node}

        </AccountSection>

    );

}
