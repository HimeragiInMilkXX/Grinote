"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import PasswordInput from "../miscellaneous/password-input";
import { cn } from "@/lib/utils";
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
    /**
     * `auth`: the auth / gate screens (Figma `Field / …`): right-aligned label, flat field, and the error as small red
     * text under the input (no red border, no box). `panel`: the same flat field inside an /account panel
     * (left-aligned label, a little lighter than the page).
     */
    appearance?: "default" | "auth" | "panel";
    /** Keep the label for screen readers only (the caller shows its own). */
    hideLabel?: boolean;
};

const PANEL_INPUT = "bg-field/56";
const AUTH_INPUT = "h-[clamp(2.5rem,2.34vw,2.8125rem)] rounded-none border-0 bg-field/27 px-[clamp(0.75rem,0.92vw,1.1rem)] text-[clamp(0.875rem,0.83vw,1rem)] font-medium placeholder:text-white/30 md:text-[clamp(0.875rem,0.83vw,1rem)] aria-invalid:border-0 aria-invalid:ring-0 dark:aria-invalid:border-0 dark:aria-invalid:ring-0";

/** One labelled input of the auth / account forms (RHF Controller + shadcn Field). */
export default function FormTextField<T extends FieldValues>( { control, name, id, label, type = "text", placeholder, autoComplete, description, disabled, hintMode = "inline", appearance = "default", hideLabel }: FormTextFieldProps<T> ) {

    const [ focused, setFocused ] = useState( false );
    const [ hovered, setHovered ] = useState( false );

    const tooltip = hintMode === "tooltip" && !!description;
    const auth = appearance === "auth";
    const flat = appearance !== "default";
    // every input already has autocomplete off (NO_AUTOFILL in ui/input.tsx); the `autoComplete` prop is kept only so callers still compile
    const autoProps = {};

    return (

        <Controller
            name={name}
            control={control}
            render={ ( { field, fieldState } ) => {

                const input = type === "password"
                    ? <PasswordInput { ...field } id={id} className={flat ? cn( AUTH_INPUT, appearance === "panel" && PANEL_INPUT ) : undefined} aria-invalid={fieldState.invalid} placeholder={placeholder} { ...autoProps } disabled={disabled} />
                    : <Input { ...field } id={id} type={type} className={flat ? cn( AUTH_INPUT, appearance === "panel" && PANEL_INPUT ) : undefined} aria-invalid={fieldState.invalid} placeholder={placeholder} { ...autoProps } disabled={disabled} />;

                return (

                    <Field data-invalid={fieldState.invalid} className={cn( flat && "gap-[clamp(0.25rem,0.4vw,0.5rem)] data-[invalid=true]:text-foreground" )}>

                        { tooltip
                            ? (
                                <FieldLabel htmlFor={id} className={cn( auth && "ml-auto text-[clamp(0.875rem,0.83vw,1rem)] font-medium", hideLabel && "sr-only" )}>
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
                            : <FieldLabel htmlFor={id} className={cn( auth && "ml-auto text-[clamp(0.875rem,0.83vw,1rem)] font-medium", hideLabel && "sr-only" )}> {label} </FieldLabel>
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
                                    <TooltipContent side="bottom" align={ auth ? "end" : "start" } className="items-start text-left">
                                        {description}
                                    </TooltipContent>
                                </Tooltip>
                            )
                            : input
                        }

                        { fieldState.invalid && <FieldError errors={[ fieldState.error ]} className={cn( flat && "text-[clamp(0.75rem,0.73vw,0.875rem)]", auth && "text-right" )}/> }

                    </Field>

                );

            } }
        />

    );

}
