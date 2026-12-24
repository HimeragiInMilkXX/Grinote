"use client"

import { usePathname, useRouter } from "next/navigation"
import { useSetAtom } from "jotai"
import { type InspectMaterialFileToolPart, type RequestMaterialUploadToolPart } from "@/tools"
import { StatusIcon } from "@/components/assistant/status-icon"
import { TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { currentMaterialTabAtom, openedMaterialTabsAtom } from "@/components/material/material-tabs"
import { assistantDrawerOpenAtom } from "@/components/assistant/assistant-drawer"
import { ErrorTrace, PendingTrace } from "./schedule-parts"
import {
  TOOL_BTN_SECONDARY,
  TOOL_CARD,
  TOOL_CARD_MUTED,
  TOOL_CARD_TITLE,
} from "@/components/assistant/card-styles"

const KIND_LABEL = { image: "画像", pdf: "PDF", audio: "音声", video: "動画" } as const

/** StructuredResult card (Figma 2049:2440) for inspect_material_file with 資料を開く action. */
export function InspectMaterialFilePart({ part, isStreaming }: { part: InspectMaterialFileToolPart, isStreaming: boolean }) {

  const router = useRouter()
  const pathname = usePathname()
  const setOpenedTabs = useSetAtom(openedMaterialTabsAtom)
  const setCurrentTab = useSetAtom(currentMaterialTabAtom)
  const setDrawerOpen = useSetAtom(assistantDrawerOpenAtom)

  const target = `マテリアル #${part.input?.material_id ?? "?"}`
  const projectId = pathname.match(/^\/project\/([^/]+)\//)?.[1] ?? null

  if (part.state === "output-available") {
    const materialId = part.input?.material_id
    const openMaterial = () => {
      if (!projectId || !materialId) return
      setOpenedTabs((tabs) => (tabs.some((t) => t.id === materialId) ? tabs : [...tabs, { id: materialId, name: part.output.name }]))
      setCurrentTab(String(materialId))
      setDrawerOpen(false)
      router.push(`/project/${projectId}/materials`)
    }

    return (
      <div className={TOOL_CARD}>
        <p className={TOOL_CARD_TITLE}>資料を読み込みました</p>
        <p className={TOOL_CARD_MUTED}>{part.output.name}</p>
        <div className="max-h-56 overflow-y-auto bg-selected p-2.5 text-sm leading-[21px] text-white">
          <p className="mb-1 text-xs font-semibold text-white/75">{KIND_LABEL[part.output.kind]}</p>
          <p className="whitespace-pre-wrap text-[13px] leading-5 text-white">{part.output.findings}</p>
        </div>
        {projectId && materialId && (
          <button type="button" onClick={openMaterial} className={`${TOOL_BTN_SECONDARY} self-start`}>
            資料を開く
          </button>
        )}
      </div>
    )
  }

  if (part.state === "output-error") return <ErrorTrace title={`${target}のファイルを読み取れませんでした`} errorText={part.errorText} />

  return <PendingTrace isStreaming={isStreaming} running={`${target}のファイルを確認中…（少し時間がかかります）`} aborted={`${target}のファイルの確認が中断されました`} />
}

/** Trace line once the upload card was answered (the open card itself is UploadRequestCard). */
export function RequestMaterialUploadPart({ part }: { part: RequestMaterialUploadToolPart }) {

  if (part.state !== "output-available") return null

  return (
    <TraceLine className="font-medium text-teal">
      <TraceIcon>
        <StatusIcon />
      </TraceIcon>
      <TraceTitle>
        {part.output.skipped || part.output.uploaded.length === 0
          ? "資料のアップロード依頼（スキップ）"
          : `資料をアップロードしました：${part.output.uploaded.map((u) => u.name).join("、")}`}
      </TraceTitle>
    </TraceLine>
  )
}
