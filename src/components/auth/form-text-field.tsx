"use client";

import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import PasswordInput from "../miscellaneous/password-input";

type FormTextFieldProps<T extends FieldValues> = {
    control: Control<T>;
    name: FieldPath<T>;
    id: string;
    label: string;
    type?: "text" | "email" | "password";
    placeholder?: string;
    autoComplete?: string;
    description?: React.ReactNode;
    disabled?: boolean;
};

/** One labelled input of the auth / account forms (RHF Controller + shadcn Field). */
export default function FormTextField<T extends FieldValues>( { control, name, id, label, type = "text", placeholder, autoComplete, description, disabled }: FormTextFieldProps<T> ) {

    return (

        <Controller
            name={name}
            control={control}
            render={ ( { field, fieldState } ) => (
                <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={id}> {label} </FieldLabel>
                    {/* FieldDescription is a <p>: block content (e.g. the password hint list) needs a <div>, or the HTML is invalid and hydration fails */}
                    { description && ( typeof description === "string"
                        ? <FieldDescription> {description} </FieldDescription>
                        : <div data-slot="field-description" className="text-left text-sm leading-normal font-normal text-muted-foreground"> {description} </div>
                    ) }
                    { type === "password"
                        ? <PasswordInput { ...field } id={id} aria-invalid={fieldState.invalid} placeholder={placeholder} autoComplete={autoComplete} disabled={disabled} />
                        : <Input { ...field } id={id} type={type} aria-invalid={fieldState.invalid} placeholder={placeholder} autoComplete={autoComplete} disabled={disabled} />
                    }
                    { fieldState.invalid && <FieldError errors={[ fieldState.error ]} /> }
                </Field>
            ) }
        />

    );

}
