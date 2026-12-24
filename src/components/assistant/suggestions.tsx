"use client"

import { useRouter } from "next/navigation"
import { useSetAtom } from "jotai"
import { assistantDrawerOpenAtom } from "@/components/assistant/assistant-drawer"
import { pendingAssistantPromptAtom } from "@/atoms/pending_assistant_prompt_atom"

const suggestions = [
  {
    label: "今のフェーズのタスクを考える",
    prompt: "進行中のフェーズの到達目標を確認して、それを達成するためのタスクを考えてください。既存のツリーも読んで、追加するべきタスクを提案してください。",
  },
  {
    label: "今のフェーズの予定を調整する",
    prompt: "進行中のフェーズのタスクと今の予定を確認して、このフェーズが終わるまでのスケジュールを調整してください。",
  },
  {
    label: "今のフェーズに役立つ資料",
    prompt: "進行中のフェーズの到達目標に役立つ資料を提案してください。",
  },
  {
    label: "今のフェーズのアドバイス",
    prompt: "進行中のフェーズの到達目標に対して、これまでの進み具合を踏まえたアドバイスをください。",
  },
]

export const PLAN_PHASES_PROMPT = "これからのフェーズを計画したいです。まずget_roadmapでexpansion_allowedを確認してください。falseなら、フェーズを追加するには少なくとも1つのフェーズを完了する必要があることを説明してください。trueなら、ask_userで追加するフェーズ数（1〜3）を確認し、夢とこれまでのフェーズを踏まえてpropose_phasesのexpansionで提案してください。"

export function Suggestions({
  projectId,
  onSelect,
}: {
  projectId: string
  onSelect: (prompt: string) => void
}) {
  const router = useRouter()
  const setPending = useSetAtom(pendingAssistantPromptAtom)
  const setOpen = useSetAtom(assistantDrawerOpenAtom)

  return (
    <div className="flex flex-col items-center gap-4">
      {suggestions.map((suggestion) => (
        <button
          key={suggestion.label}
          type="button"
          onClick={() => onSelect(suggestion.prompt)}
          className="flex h-9 cursor-pointer items-center justify-center bg-selected px-2.5 text-sm font-semibold leading-[21px] text-white whitespace-nowrap outline-none transition-colors hover:bg-selected/80 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {suggestion.label}
        </button>
      ))}
      <button
        type="button"
        onClick={() => {
          setPending({ projectId, context: { page: "roadmap_counselling" }, text: PLAN_PHASES_PROMPT })
          setOpen(false)
          router.push(`/project/${projectId}/roadmap-counselling?mode=plan`)
        }}
        className="flex h-9 cursor-pointer items-center justify-center bg-selected px-2.5 text-sm font-semibold leading-[21px] text-white whitespace-nowrap outline-none transition-colors hover:bg-selected/80 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        これからのフェーズを計画する
      </button>
    </div>
  )
}
