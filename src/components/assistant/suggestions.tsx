"use client"

import { useRouter } from "next/navigation"
import { useSetAtom } from "jotai"
import { Button } from "@/components/ui/button"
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
    <div className="flex flex-wrap justify-center gap-2">
      {suggestions.map((suggestion) => (
        <Button
          key={suggestion.label}
          variant="outline"
          size="sm"
          onClick={() => onSelect(suggestion.prompt)}
        >
          {suggestion.label}
        </Button>
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setPending({ projectId, context: { page: "roadmap_counselling" }, text: PLAN_PHASES_PROMPT })
          setOpen(false)
          router.push(`/project/${projectId}/roadmap-counselling?mode=plan`)
        }}
      >
        これからのフェーズを計画する
      </Button>
    </div>
  )
}
