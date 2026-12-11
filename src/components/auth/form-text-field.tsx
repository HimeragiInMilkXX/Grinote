"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import PasswordInput from "../miscellaneous/password-input";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";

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
    /**
     * Where the hint (`description`) is shown. `inline` (default): as text under the label.
     * `tooltip`: in a tooltip anchored to the input, open while the field is focused or hovered
     * (also while hovering the ⓘ next to the label), so it stays visible while typing.
     */
    hintMode?: "inline" | "tooltip";
};

/** One labelled input of the auth / account forms (RHF Controller + shadcn Field). */
export default function FormTextField<T extends FieldValues>( { control, name, id, label, type = "text", placeholder, autoComplete, description, disabled, hintMode = "inline" }: FormTextFieldProps<T> ) {

    const [ focused, setFocused ] = useState( false );
    const [ hovered, setHovered ] = useState( false );

    const tooltip = hintMode === "tooltip" && !!description;

    return (

        <Controller
            name={name}
            control={control}
            render={ ( { field, fieldState } ) => {

                const input = type === "password"
                    ? <PasswordInput { ...field } id={id} aria-invalid={fieldState.invalid} placeholder={placeholder} autoComplete={autoComplete} disabled={disabled} />
                    : <Input { ...field } id={id} type={type} aria-invalid={fieldState.invalid} placeholder={placeholder} autoComplete={autoComplete} disabled={disabled} />;

                return (

                    <Field data-invalid={fieldState.invalid}>

                        { tooltip
                            ? (
                                <FieldLabel htmlFor={id}>
                                    {label}
                                    <span
                                        className="inline-flex text-muted-foreground"
                                        onMouseEnter={ () => setHovered( true ) }
                                        onMouseLeave={ () => setHovered( false ) }
                                        aria-hidden="true"
                                    >
                                        <Info className="size-3.5"/>
                                    </span>
                                </FieldLabel>
                            )
                            : <FieldLabel htmlFor={id}> {label} </FieldLabel>
                        }

                        {/* FieldDescription is a <p>: block content (e.g. the password hint list) needs a <div>, or the HTML is invalid and hydration fails */}
                        { description && !tooltip && ( typeof description === "string"
                            ? <FieldDescription> {description} </FieldDescription>
                            : <div data-slot="field-description" className="text-left text-sm leading-normal font-normal text-muted-foreground"> {description} </div>
                        ) }

                        { tooltip
                            ? (
                                <Tooltip open={ !disabled && ( focused || hovered ) }>
                                    <TooltipTrigger
                                        render={ <div/> }
                                        onFocusCapture={ () => setFocused( true ) }
                                        onBlurCapture={ () => setFocused( false ) }
                                        onMouseEnter={ () => setHovered( true ) }
                                        onMouseLeave={ () => setHovered( false ) }
                                    >
                                        {input}
                                    </TooltipTrigger>
                                    <TooltipContent side="right" align="start" className="items-start text-left">
                                        {description}
                                    </TooltipContent>
                                </Tooltip>
                            )
                            : input
                        }

                        { fieldState.invalid && <FieldError errors={[ fieldState.error ]} /> }

                    </Field>

                );

            } }
        />

    );

}
