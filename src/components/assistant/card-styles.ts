/** Shared Figma classes for Project Assistant action cards, trace cards, and fallback notices (Slice 8). */

export const STICKY_CARD_WRAP =
  "sticky bottom-2 isolate z-50 mx-auto w-full max-w-[672px] px-[22px] pt-2"

export const TOOL_CARD =
  "flex w-full flex-col gap-2.5 bg-dark p-3 text-sm text-white"

export const TOOL_CARD_TITLE = "text-base font-bold leading-6 text-white"

export const TOOL_CARD_MUTED = "text-[13px] leading-5 text-white/75"

export const TOOL_CARD_ROW =
  "flex w-full items-start gap-2 bg-selected p-2 text-[13px] leading-5 text-white transition-colors"

export const TOOL_BTN_SECONDARY =
  "inline-flex h-9 cursor-pointer items-center justify-center bg-dark px-2.5 text-sm font-semibold leading-[21px] text-white whitespace-nowrap outline-none transition-colors hover:bg-selected focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45"

export const TOOL_BTN_PRIMARY =
  "inline-flex h-9 cursor-pointer items-center justify-center bg-teal px-2.5 text-sm font-semibold leading-[21px] text-white whitespace-nowrap outline-none transition-opacity hover:bg-teal/85 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45"

export const TRACE_CARD_OK =
  "flex w-full flex-col gap-1.5 rounded-[8px] border border-teal bg-dark p-3.5 text-left text-white"

export const TRACE_CARD_RUNNING =
  "flex w-full flex-col gap-1.5 rounded-[8px] border border-line bg-dark p-3.5 text-left text-white"

export const TRACE_CARD_ERROR =
  "flex w-full flex-col gap-1.5 rounded-[8px] border border-destructive bg-dark p-3.5 text-left text-white"

export const TRACE_CARD_REASONING =
  "flex w-full flex-col gap-1.5 rounded-[8px] border border-[#d8a7c2] bg-dark p-3.5 text-left text-white"

export const TRACE_CARD_WARNING =
  "flex w-full flex-col gap-1.5 rounded-[8px] border border-warning bg-dark p-3.5 text-left text-white"

export const EXTENDED_RESULT_CARD =
  "flex w-full flex-col gap-1.5 rounded-[8px] border border-line bg-selected px-3.5 py-3 text-left text-white"
