"use client"

import { errorText } from "@/lib/errors/display";
import { type RequestMaterialUploadToolPart } from "@/tools"
import { UPLOAD_REQUEST_MAX_FILES, type UploadAccept } from "@/tools/request_material_upload"
import { Button } from "@/components/ui/button"
import { detectMaterialType, fileBaseName } from "@/lib/materials/detect-type"
import { saveMaterial, setMaterialNodeLinks } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import type { MaterialCreateFormOutput } from "@/components/material/create/material-create-panel"
import { materialListVersionAtom } from "@/atoms/material_atoms"
import { useSetAtom } from "jotai"
import { useRef, useState } from "react"
import { FileUp, Paperclip, X } from "lucide-react"
import { cn } from "@/lib/utils"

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
      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <FileUp className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="flex flex-col gap-1">
            <p className="font-medium">資料のアップロードをお願いします</p>
            <p className="text-muted-foreground">{input.reason}</p>
            <ul className="list-disc pl-5">
              {input.wanted.map((w) => <li key={w}>{w}</li>)}
            </ul>
          </div>
        </div>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files) }}
          disabled={busy}
          className={cn(
            "flex flex-col items-center gap-1 rounded-2xl border-2 border-dashed p-4 text-xs text-muted-foreground transition-colors cursor-pointer",
            dragging && "border-primary bg-primary/5"
          )}
        >
          <span>ここにドロップ、またはクリックして選択</span>
          <span>{ACCEPT_LABEL[accept]}・{UPLOAD_REQUEST_MAX_FILES}件まで・マテリアルに保存されます</span>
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
          <ul className="flex flex-col gap-1">
            {files.map((f) => (
              <li key={`${f.name}-${f.size}`} className="flex items-center gap-2 text-xs">
                <Paperclip className="size-3 shrink-0" />
                <span className="truncate">{f.name}</span>
                <span className="text-muted-foreground">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                <button type="button" aria-label="外す" className="ml-auto cursor-pointer" disabled={busy} onClick={() => setFiles(files.filter((x) => x !== f))}>
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {error && <p className="text-xs text-destructive" role="alert">{error}</p>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={() => onAnswer(part.toolCallId, { skipped: true, uploaded: [] })}>
            スキップ
          </Button>
          <Button size="sm" disabled={busy || files.length === 0} onClick={upload}>
            {busy ? "アップロード中…" : `${files.length}件をアップロード`}
          </Button>
        </div>
      </div>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-2 isolate z-50 mx-auto w-full max-w-2xl px-6 pt-2">
      <div className="w-full rounded-3xl bg-popover p-4 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10">
        {children}
      </div>
    </div>
  )
}
