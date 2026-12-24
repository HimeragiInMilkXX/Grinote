"use client"

import { errorText } from "@/lib/errors/display";
import { type RequestMaterialUploadToolPart } from "@/tools"
import { UPLOAD_REQUEST_MAX_FILES, type UploadAccept } from "@/tools/request_material_upload"
import { detectMaterialType, fileBaseName } from "@/lib/materials/detect-type"
import { saveMaterial, setMaterialNodeLinks } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import type { MaterialCreateFormOutput } from "@/components/material/create/material-create-panel"
import { materialListVersionAtom } from "@/atoms/material_atoms"
import { useSetAtom } from "jotai"
import { useRef, useState } from "react"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  STICKY_CARD_WRAP,
  TOOL_BTN_PRIMARY,
  TOOL_BTN_SECONDARY,
  TOOL_CARD,
  TOOL_CARD_MUTED,
  TOOL_CARD_TITLE,
} from "./card-styles"

type Uploaded = { material_id: number; name: string; type: string }

const ACCEPT_ATTR: Record<UploadAccept, string> = {
  any: "image/*,application/pdf,audio/*,video/*",
  image: "image/*",
  pdf: "application/pdf",
  audio: "audio/*",
  video: "video/*",
}

const ACCEPT_LABEL: Record<UploadAccept, string> = {
  any: "画像・PDF・音声・動画",
  image: "画像",
  pdf: "PDF",
  audio: "音声",
  video: "動画",
}

/** Sticky card for request_material_upload: the chosen files become materials, then the chat continues. */
export function UploadRequestCard({
  part,
  project_id,
  onAnswer,
}: {
  part: RequestMaterialUploadToolPart
  project_id: string
  onAnswer: (toolCallId: string, output: { skipped: boolean; uploaded: Uploaded[] }) => void
}) {

  const bumpMaterials = useSetAtom(materialListVersionAtom)
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const input = part.state === "input-available" ? part.input : null

  if (!input) {
    return (
      <Shell>
        <div className="flex shimmer items-center gap-2 py-2 text-muted-foreground">アップロードの依頼を準備中…</div>
      </Shell>
    )
  }

  const accept = input.accept ?? "any"

  const addFiles = (list: FileList | File[]) => {
    setError(null)
    const next = [...files]
    for (const file of Array.from(list)) {
      if (!detectMaterialType(file)) {
        setError(`「${file.name}」は対応していない形式です（${ACCEPT_LABEL.any}）。`)
        continue
      }
      if (next.length >= UPLOAD_REQUEST_MAX_FILES) {
        setError(`一度に${UPLOAD_REQUEST_MAX_FILES}件までです。`)
        break
      }
      if (!next.some((f) => f.name === file.name && f.size === file.size)) next.push(file)
    }
    setFiles(next)
  }

  const upload = async () => {
    setBusy(true)
    setError(null)
    const uploaded: Uploaded[] = []
    try {
      for (const file of files) {
        const type = detectMaterialType(file)
        if (!type) continue
        const material = await saveMaterial(project_id, {
          type,
          name: fileBaseName(file.name),
          color: "#000000",
          label: "",
          description: "",
          file,
          link: undefined,
        } as MaterialCreateFormOutput)
        uploaded.push({ material_id: material.id, name: material.name, type: material.type })
        if (input.link_node_ids?.length) {
          // best-effort: a stale or root node id must not lose the upload
          await setMaterialNodeLinks(project_id, material.id, input.link_node_ids).catch(() => undefined)
        }
      }
      bumpMaterials((v) => v + 1)
      onAnswer(part.toolCallId, { skipped: false, uploaded })
    } catch (e) {
      setError(`アップロードに失敗しました：${errorText(e)}`)
      // files saved before the failure are still reported so the assistant can use them
      if (uploaded.length) {
        bumpMaterials((v) => v + 1)
        onAnswer(part.toolCallId, { skipped: false, uploaded })
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <div className="flex flex-col gap-2.5">
        <p className={TOOL_CARD_TITLE}>資料のアップロードをお願いします</p>
        <div className="flex flex-col gap-1">
          <p className={TOOL_CARD_MUTED}>{input.reason}</p>
          {input.wanted.length > 0 && (
            <ul className="list-disc pl-5 text-[13px] leading-5 text-white/80">
              {input.wanted.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
          <p className={TOOL_CARD_MUTED}>
            {ACCEPT_LABEL[accept]}・{UPLOAD_REQUEST_MAX_FILES}件まで・選んだファイルはマテリアルに保存されます
          </p>
        </div>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files) }}
          disabled={busy}
          className={cn(
            "flex w-full cursor-pointer flex-col items-start gap-0.5 bg-selected p-2.5 text-left text-sm leading-[21px] text-white outline-none transition-colors hover:bg-field/45 focus-visible:ring-2 focus-visible:ring-teal disabled:cursor-not-allowed disabled:opacity-50",
            dragging && "ring-2 ring-teal bg-field/45"
          )}
        >
          <span>ここにドロップ、またはクリックして選択</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTR[accept]}
          className="hidden"
          onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = "" }}
        />

        {files.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {files.map((f) => (
              <li key={`${f.name}-${f.size}`} className="flex items-center justify-between gap-2 bg-selected px-2.5 py-2 text-sm leading-[21px] text-white">
                <span className="min-w-0 truncate">
                  {f.name}
                  <span className="ml-2 text-xs text-white/60">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                </span>
                <button
                  type="button"
                  aria-label="外す"
                  className="shrink-0 cursor-pointer p-0.5 text-white/75 hover:text-white disabled:opacity-40"
                  disabled={busy}
                  onClick={() => setFiles(files.filter((x) => x !== f))}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {error && <p className="text-xs text-destructive" role="alert">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            className={TOOL_BTN_SECONDARY}
            disabled={busy}
            onClick={() => onAnswer(part.toolCallId, { skipped: true, uploaded: [] })}
          >
            スキップ
          </button>
          <button
            type="button"
            className={TOOL_BTN_PRIMARY}
            disabled={busy || files.length === 0}
            onClick={upload}
          >
            {busy ? "アップロード中…" : files.length === 0 ? "アップロード" : `${files.length}件をアップロード`}
          </button>
        </div>
      </div>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className={STICKY_CARD_WRAP}>
      <div className={TOOL_CARD}>
        {children}
      </div>
    </div>
  )
}
