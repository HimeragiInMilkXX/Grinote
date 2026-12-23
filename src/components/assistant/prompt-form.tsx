"use client"

import * as React from "react"
import { ArrowUpIcon, SquareIcon } from "lucide-react"

import { type GatewayModel } from "@/lib/ai/models"
import { ModelSelect } from "@/components/assistant/model-select"
import { NO_AUTOFILL } from "@/lib/no-autofill"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group"

export function PromptForm({
  models,
  model,
  onModelChange,
  isBusy,
  onSubmit,
  onStop,
  appearance = "default",
}: {
  models: GatewayModel[]
  model: string
  onModelChange: (model: string) => void
  isBusy: boolean
  onSubmit: (text: string) => void
  onStop: () => void
  appearance?: "default" | "counselling"
}) {
  const [input, setInput] = React.useState("")

  function handleSubmit(event?: React.FormEvent) {
    event?.preventDefault()
    const text = input.trim()
    if (!text || isBusy) return
    onSubmit(text)
    setInput("")
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()
      handleSubmit()
    }
  }

  if (appearance === "counselling") {
    return (
      <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 bg-field/27 p-3">
        <textarea
          rows={1}
          placeholder="メッセージを入力…"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          className="min-h-[24px] max-h-28 w-full resize-none bg-transparent text-sm leading-relaxed text-white placeholder:text-white/55 outline-none"
          {...NO_AUTOFILL}
        />
        <div className="flex items-center justify-between gap-2">
          <div className="bg-dark">
            <ModelSelect
              models={models}
              value={model}
              onValueChange={onModelChange}
            />
          </div>
          {isBusy ? (
            <button
              type="button"
              aria-label="生成を停止"
              onClick={onStop}
              className="flex h-9 w-[76px] shrink-0 cursor-pointer items-center justify-center bg-dark text-white transition-colors hover:bg-deep"
            >
              <SquareIcon className="size-3.5" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="flex h-9 w-[76px] shrink-0 cursor-pointer items-center justify-center bg-teal text-sm font-semibold text-white transition-opacity hover:bg-teal/85 disabled:cursor-not-allowed disabled:opacity-45"
            >
              送信
            </button>
          )}
        </div>
      </form>
    )
  }

  return (
    <form onSubmit={handleSubmit}>
      <InputGroup>
        <InputGroupTextarea
          placeholder="メッセージを入力…"
          className="p-3.5"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
        />
        <InputGroupAddon align="block-end">
          <ModelSelect
            models={models}
            value={model}
            onValueChange={onModelChange}
          />
          {isBusy ? (
            <InputGroupButton
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="生成を停止"
              className="ml-auto"
              onClick={onStop}
            >
              <SquareIcon />
            </InputGroupButton>
          ) : (
            <InputGroupButton
              type="submit"
              size="icon-sm"
              variant="default"
              aria-label="送信"
              className="ml-auto"
              disabled={!input.trim()}
            >
              <ArrowUpIcon />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}
