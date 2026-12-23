"use client"

import { NO_AUTOFILL } from "@/lib/no-autofill"
import { cn } from "@/lib/utils"
import type { DurationObject } from "@/types/global"
import { ChevronDown, ChevronUp } from "lucide-react"
import { useEffect, useRef, useState } from "react"

type Unit = "hours" | "minutes"

const toTotalMinutes = ( v: DurationObject | null | undefined ) => {
    const h = Number( v?.hours ) || 0
    const m = Number( v?.minutes ) || 0
    return Math.max( 0, h * 60 + m )
}

const fromTotalMinutes = ( total: number ): DurationObject => ( { hours: Math.floor( total / 60 ), minutes: total % 60, seconds: 0 } )

/**
 * Hours + minutes (no seconds). Each part can be typed, scrolled with the mouse wheel,
 * changed with ↑/↓ (Shift = ±5 minutes / ±1 hour) or with the ▲▼ buttons.
 * Always emits `seconds: 0`.
 */
export function DurationField( {
    value,
    onChange,
    maxHours = 10,
    disabled = false,
    id,
    className,
    "aria-invalid": ariaInvalid,
}: {
    value: DurationObject | null | undefined
    onChange?: ( value: DurationObject ) => void
    maxHours?: number
    disabled?: boolean
    id?: string
    className?: string
    "aria-invalid"?: boolean
} ) {

    const total = toTotalMinutes( value )
    const max = maxHours * 60

    const commit = ( next: number ) => {
        if( disabled || !onChange ) return
        onChange( fromTotalMinutes( Math.min( max, Math.max( 0, Math.round( next ) ) ) ) )
    }

    const step = ( unit: Unit, delta: number ) => commit( total + ( unit === "hours" ? delta * 60 : delta ) )

    const setPart = ( unit: Unit, part: number ) => {
        const { hours, minutes } = fromTotalMinutes( total )
        commit( unit === "hours" ? Math.min( maxHours, part ) * 60 + minutes : hours * 60 + Math.min( 59, part ) )
    }

    const { hours, minutes } = fromTotalMinutes( total )

    return (
        <div id={id} className={cn( "flex items-center gap-3", disabled && "opacity-60", className )} aria-invalid={ariaInvalid}>
            <Part unit="hours" label="時間" value={hours} max={maxHours} disabled={disabled} onStep={d => step( "hours", d )} onSet={v => setPart( "hours", v )}/>
            <Part unit="minutes" label="分" value={minutes} max={59} disabled={disabled} onStep={d => step( "minutes", d )} onSet={v => setPart( "minutes", v )}/>
        </div>
    )

}

function Part( { unit, label, value, max, disabled, onStep, onSet }: {
    unit: Unit
    label: string
    value: number
    max: number
    disabled: boolean
    onStep: ( delta: number ) => void
    onSet: ( value: number ) => void
} ) {

    const inputRef = useRef<HTMLInputElement>( null )
    const [ draft, setDraft ] = useState<string | null>( null )

    // the wheel must not scroll the page while it changes the value (React's onWheel is passive)
    const stepRef = useRef( onStep )
    useEffect( () => { stepRef.current = onStep } )
    useEffect( () => {
        const el = inputRef.current
        if( !el || disabled ) return
        const onWheel = ( e: WheelEvent ) => {
            if( e.deltaY === 0 ) return
            e.preventDefault()
            stepRef.current( e.deltaY < 0 ? 1 : -1 )
        }
        el.addEventListener( "wheel", onWheel, { passive: false } )
        return () => el.removeEventListener( "wheel", onWheel )
    }, [ disabled ] )

    const finish = () => {
        if( draft === null ) return
        const n = Number( draft )
        if( draft !== "" && Number.isFinite( n ) ) onSet( Math.min( max, Math.max( 0, Math.floor( n ) ) ) )
        setDraft( null )
    }

    const big = unit === "hours" ? 1 : 5

    return (
        <div className="flex items-center gap-1">
            <div className="flex flex-col items-center">
                <button type="button" tabIndex={-1} disabled={disabled} aria-label={`${label}を増やす`} onClick={() => onStep( 1 )}
                    className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:pointer-events-none cursor-pointer">
                    <ChevronUp className="size-4"/>
                </button>
                <input
                    ref={inputRef}
                    type="text"
                    inputMode="numeric"
                    {...NO_AUTOFILL}
                    aria-label={label}
                    disabled={disabled}
                    value={draft ?? String( value ).padStart( 2, "0" )}
                    onFocus={e => e.currentTarget.select()}
                    onChange={e => {
                        const digits = e.target.value.replace( /\D/g, "" ).slice( 0, 2 )
                        setDraft( digits )
                        // apply as you type when it is a valid value
                        if( digits !== "" && Number( digits ) <= max ) onSet( Number( digits ) )
                    }}
                    onBlur={finish}
                    onKeyDown={e => {
                        if( e.key === "ArrowUp" ) { e.preventDefault(); setDraft( null ); onStep( e.shiftKey ? big : 1 ) }
                        else if( e.key === "ArrowDown" ) { e.preventDefault(); setDraft( null ); onStep( e.shiftKey ? -big : -1 ) }
                        else if( e.key === "Enter" ) { e.preventDefault(); finish() }
                    }}
                    className="h-10 w-14 rounded-md border bg-background text-center font-mono text-lg tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
                />
                <button type="button" tabIndex={-1} disabled={disabled} aria-label={`${label}を減らす`} onClick={() => onStep( -1 )}
                    className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:pointer-events-none cursor-pointer">
                    <ChevronDown className="size-4"/>
                </button>
            </div>
            <span className="text-sm text-muted-foreground">{label}</span>
        </div>
    )

}
