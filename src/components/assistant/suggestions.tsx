"use client"

import { Button } from "@/components/ui/button"

const suggestions = [
  {
    label: "目標を分解する",
    prompt: "最終目標を、達成までの段階とタスクに分解してください。",
  },
  {
    label: "スケジュールを調整する",
    prompt: "残っているタスクと今の予定を確認して、スケジュールを調整してください。",
  },
  {
    label: "資料を提案する",
    prompt: "今の目標とタスクに役立つ資料を提案してください。",
  },
  {
    label: "目標達成のアドバイス",
    prompt: "これまでの進み具合を踏まえて、目標を達成するためのアドバイスをください。",
  },
]

export function Suggestions({
  onSelect,
}: {
  onSelect: (prompt: string) => void
}) {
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
    </div>
  )
}
