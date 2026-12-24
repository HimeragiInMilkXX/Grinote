"use client"

import * as React from "react"
import { format, isValid, parse } from "date-fns"
import { ja as jaDateFns } from "date-fns/locale"
import { ja } from "react-day-picker/locale"
import { CalendarIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

const KEY_FORMAT = "yyyy-MM-dd"

/** `yyyy-MM-dd` → local Date (undefined when empty or invalid). */
export function parseDateKey(value: string | null | undefined): Date | undefined {

  if (!value) return undefined
  const date = parse(value, KEY_FORMAT, new Date())
  return isValid(date) ? date : undefined

}

/** 2026年12月11日（金） */
export function formatDateJa(date: Date): string {

  return format(date, "yyyy年M月d日（EEE）", { locale: jaDateFns })

}

type DatePickerProps = {
  /** `yyyy-MM-dd`, or "" for no date. */
  value: string
  onChange: (value: string) => void
  /** Earliest / latest selectable day, `yyyy-MM-dd`. */
  min?: string
  max?: string
  disabled?: boolean
  id?: string
  placeholder?: string
  "aria-label"?: string
  "aria-invalid"?: boolean
  /** `dropdown` adds month / year selects (for far-away dates such as a birthday). */
  captionLayout?: "label" | "dropdown"
  /** Shows a 「クリア」 button (for optional dates). */
  clearable?: boolean
  className?: string
}

/**
 * Date field with a calendar popover (Japanese). Replaces the native `<input type="date">`.
 * ‹ › move between months with a horizontal slide; days outside min / max are disabled.
 */
function DatePicker({
  value,
  onChange,
  min,
  max,
  disabled,
  id,
  placeholder = "日付を選択",
  captionLayout = "dropdown",
  clearable = false,
  className,
  ...aria
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)

  const selected = parseDateKey(value)
  const minDate = parseDateKey(min)
  const maxDate = parseDateKey(max)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-label={aria["aria-label"]}
            aria-invalid={aria["aria-invalid"]}
            data-empty={!selected}
            className={cn(
              "w-full justify-start gap-2 px-2.5 text-left font-normal data-[empty=true]:text-muted-foreground",
              className
            )}
          />
        }
      >
        <CalendarIcon />
        {selected ? formatDateJa(selected) : placeholder}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto rounded-[10px] border border-line bg-dark p-3.5 shadow-lg">
        <Calendar
          mode="single"
          locale={ja}
          animate
          captionLayout={captionLayout}
          selected={selected}
          defaultMonth={selected ?? (minDate && minDate > new Date() ? minDate : undefined)}
          startMonth={minDate ?? (captionLayout === "dropdown" ? new Date(1900, 0) : undefined)}
          endMonth={maxDate ?? (captionLayout === "dropdown" ? new Date(new Date().getFullYear() + 20, 11) : undefined)}
          disabled={[
            ...(minDate ? [{ before: minDate }] : []),
            ...(maxDate ? [{ after: maxDate }] : []),
          ]}
          onSelect={(date) => {
            if (!date) return
            onChange(format(date, KEY_FORMAT))
            setOpen(false)
          }}
        />
        {clearable && selected && (
          <div className="mt-2.5 flex justify-end">
            <Button
              type="button"
              variant="secondary"
              size="modal"
              onClick={() => {
                onChange("")
                setOpen(false)
              }}
            >
              クリア
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

export { DatePicker }
