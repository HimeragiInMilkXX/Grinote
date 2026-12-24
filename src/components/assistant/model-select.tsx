"use client"

import * as React from "react"

import { type GatewayModel } from "@/lib/ai/models"
import { AssistantPopup } from "@/components/assistant/theme-provider"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export function ModelSelect({
  models,
  value,
  onValueChange,
}: {
  models: GatewayModel[]
  value: string
  onValueChange: (value: string) => void
}) {
  const items = React.useMemo(
    () => models.map((model) => ({ label: model.name, value: model.id })),
    [models]
  )

  // One labelled group per `group` (クラウド / ローカル（予備）), in list order.
  const groups = React.useMemo(() => {
    const byGroup = new Map<string, GatewayModel[]>()
    for (const model of models) {
      byGroup.set(model.group, [...(byGroup.get(model.group) ?? []), model])
    }
    return [...byGroup]
  }, [models])

  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange(next)
      }}
    >
      <SelectTrigger
        aria-label="モデル"
        className="h-9 max-w-[230px] rounded-none border-0 bg-dark px-2.5 text-sm font-semibold leading-[21px] text-white hover:bg-dark/80 dark:bg-dark dark:hover:bg-dark/80"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        side="top"
        align="start"
        sideOffset={8}
        alignItemWithTrigger={false}
        className="w-[min(320px,calc(100vw-3rem))] min-w-[260px] rounded-none border border-line bg-dark p-3 text-white shadow-xl"
        render={(props) => <AssistantPopup {...props} />}
      >
        <div className="mb-2 flex flex-col gap-0.5 px-1">
          <p className="text-base font-bold leading-6 text-white">モデルを選択</p>
          <p className="text-[13px] leading-5 text-white/75">実際の項目は環境によって変わります</p>
        </div>
        {groups.map(([group, groupModels]) => (
          <SelectGroup key={group} className="mb-1.5 flex flex-col gap-1.5 last:mb-0">
            {groups.length > 1 && (
              <SelectLabel className="px-1 py-0.5 text-[11px] font-medium text-white/60">
                {group}
              </SelectLabel>
            )}
            {groupModels.map((model) => (
              <SelectItem
                key={model.id}
                value={model.id}
                className="rounded-none bg-selected px-2.5 py-2 text-[13px] leading-5 text-white data-[highlighted]:bg-field/45 focus:bg-field/45"
              >
                {model.name}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}
