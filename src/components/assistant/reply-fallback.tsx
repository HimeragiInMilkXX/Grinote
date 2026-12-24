"use client"

import {
  CircleSlashIcon,
  HourglassIcon,
  RefreshCcwIcon,
  SquareIcon,
  StepForwardIcon,
} from "lucide-react"

import { type ReplyIssue } from "@/lib/ai/reply-status"
import { TRACE_CARD_ERROR, TRACE_CARD_RUNNING, TRACE_CARD_WARNING } from "./card-styles"

export type FallbackKind = ReplyIssue | "stalled"

export type FallbackActions = {
  retry: () => void
  sendText: (text: string) => void
  wait: () => void
  stopAndRetry: () => void
}

// Follow-up prompts sent as a normal user message.
const CONTINUE_TEXT = "続きをお願いします。"
const NEXT_STEP_TEXT = "続けてください。"
const ANSWER_TEXT = "考えた内容をもとに回答してください。"

type Action = { label: string; icon?: React.ReactNode; onClick: () => void }

export function ReplyFallback({
  kind,
  errorMessage,
  autoRetried,
  actions,
}: {
  kind: FallbackKind
  errorMessage?: string
  autoRetried?: boolean
  actions: FallbackActions
}) {
  const retry: Action = {
    label: "再試行",
    icon: <RefreshCcwIcon className="size-3.5" />,
    onClick: actions.retry,
  }

  // The user stopped it on purpose: a quiet line, not an alert.
  if (kind === "stopped") {
    return (
      <div className="flex items-center gap-2 text-xs text-white/75">
        <CircleSlashIcon className="size-3.5" />
        <span>停止しました</span>
        <FallbackButton action={retry} />
      </div>
    )
  }

  const content: Record<
    Exclude<FallbackKind, "stopped">,
    {
      title: string
      description?: string
      tone: "error" | "warning" | "neutral"
      actions: Action[]
    }
  > = {
    error: {
      title: "応答の取得に失敗しました",
      description: errorMessage,
      tone: "error",
      actions: [retry],
    },
    interrupted: {
      title: "応答が中断されました",
      description: "接続が切れたか、モデルが応答を中断しました。もう一度お試しください",
      tone: "error",
      actions: [retry],
    },
    empty: {
      title: "考えましたが、返答がありませんでした",
      description: autoRetried
        ? "自動で再試行しましたが、返答がありませんでした。もう一度試すか、別のモデルを選んでください"
        : "もう一度試すか、別のモデルを選んでください",
      tone: "warning",
      actions: [
        retry,
        {
          label: "回答を求める",
          icon: <StepForwardIcon className="size-3.5" />,
          onClick: () => actions.sendText(ANSWER_TEXT),
        },
      ],
    },
    length: {
      title: "出力の上限に達したため途中で切れました",
      tone: "warning",
      actions: [
        {
          label: "続きを生成",
          icon: <StepForwardIcon className="size-3.5" />,
          onClick: () => actions.sendText(CONTINUE_TEXT),
        },
      ],
    },
    "step-limit": {
      title: "処理ステップの上限に達しました",
      description: "作業の途中で止まっています。続けますか？",
      tone: "warning",
      actions: [
        {
          label: "続ける",
          icon: <StepForwardIcon className="size-3.5" />,
          onClick: () => actions.sendText(NEXT_STEP_TEXT),
        },
      ],
    },
    stalled: {
      title: "応答が止まっているようです",
      description: "モデルの読み込み中の可能性もあります",
      tone: "neutral",
      actions: [
        { label: "待つ", icon: <HourglassIcon className="size-3.5" />, onClick: actions.wait },
        {
          label: "停止して再試行",
          icon: <SquareIcon className="size-3.5" />,
          onClick: actions.stopAndRetry,
        },
      ],
    },
  }

  const view = content[kind]
  const cardClass =
    view.tone === "error"
      ? TRACE_CARD_ERROR
      : view.tone === "warning"
        ? TRACE_CARD_WARNING
        : TRACE_CARD_RUNNING
  const titleClass =
    view.tone === "error"
      ? "text-destructive"
      : view.tone === "warning"
        ? "text-warning"
        : "text-white"

  return (
    <div role="alert" className={cardClass}>
      <p className={`text-xs font-bold leading-normal ${titleClass}`}>{view.title}</p>
      {view.description && (
        <p className="text-[11px] leading-[1.45] text-white/80 wrap-break-word">{view.description}</p>
      )}
      <div className="mt-1 flex flex-wrap gap-2">
        {view.actions.map((action) => (
          <FallbackButton key={action.label} action={action} />
        ))}
      </div>
    </div>
  )
}

function FallbackButton({ action }: { action: Action }) {
  return (
    <button
      type="button"
      onClick={action.onClick}
      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[5px] bg-panel px-3.5 py-[7px] text-xs font-bold leading-normal text-white outline-none transition-colors hover:bg-panel/80 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {action.icon}
      {action.label}
    </button>
  )
}
