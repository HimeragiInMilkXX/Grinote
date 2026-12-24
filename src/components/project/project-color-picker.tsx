"use client";

import PopoverSimplfied from "@/components/miscellaneous/popover";
import { Input } from "@/components/ui/input";
import { projectColorHex, type ProjectColor } from "@/lib/projects/colors";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { HexColorPicker } from "react-colorful";

type Props = {
    value: ProjectColor | undefined;
    onChange: ( value: ProjectColor ) => void;
    disabled?: boolean;
    id?: string;
    className?: string;
    "aria-invalid"?: boolean;
    "aria-labelledby"?: string;
    "aria-label"?: string;
};

/**
 * Figma `Input / Color` (matches `Page / Project / Settings / Basic` and `MaterialCommonFields`):
 * clickable color swatch opening a `HexColorPicker` popover + direct `#rrggbb` hex text input.
 */
const ProjectColorPicker = ( { value, onChange, disabled = false, id, className, ...aria }: Props ) => {

    const [ open, setOpen ] = useState( false );
    const hex = projectColorHex( value );

    return (
        <div
            className={cn(
                "flex h-[41px] items-center gap-3.5 border-b border-deep px-2.5 transition-colors focus-within:border-teal",
                aria[ "aria-invalid" ] && "border-destructive",
                className,
            )}
        >
            <PopoverSimplfied
                props={{ open: disabled ? false : open, onOpenChange: next => { if( !disabled ) setOpen( next ); } }}
                trigger={
                    <button
                        type="button"
                        disabled={disabled}
                        aria-label="カラーピッカーを開く"
                        className="h-6 w-[clamp(5rem,7.1vw,8.5rem)] shrink-0 cursor-pointer border border-surface-dark outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-teal disabled:cursor-default disabled:opacity-75"
                        style={{ backgroundColor: hex }}
                    />
                }
                content={
                    <HexColorPicker
                        color={hex}
                        onChange={next => onChange( next.toLowerCase() )}
                    />
                }
            />

            <Input
                id={id}
                type="text"
                value={ value ?? "" }
                disabled={disabled}
                onChange={ e => onChange( e.target.value ) }
                placeholder="#0f766e"
                aria-invalid={aria[ "aria-invalid" ]}
                aria-labelledby={aria[ "aria-labelledby" ]}
                aria-label={aria[ "aria-label" ] ?? "カラーコード"}
                className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 font-mono text-[clamp(.95rem,1.04vw,1.25rem)] font-medium uppercase text-white shadow-none ring-0 placeholder:text-white/25 focus-visible:ring-0 disabled:cursor-default disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent md:text-[clamp(.95rem,1.04vw,1.25rem)]"
            />
        </div>
    );

};

export default ProjectColorPicker;
