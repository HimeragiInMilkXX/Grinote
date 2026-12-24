"use client"

import { useEffect, useState } from "react"
import { useSetAtom } from "jotai"
import { toast } from "sonner"
import { MoreVertical } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { AssistantPopup } from "@/components/assistant/theme-provider"
import { useChatContext } from "@/providers/chat-provider"
import { graphEditReviewedProposalAtom } from "@/atoms/graph_edit_reviewed_proposal_atom"
import { pendingAssistantPromptAtom } from "@/atoms/pending_assistant_prompt_atom"
import { deleteSavedChat, listSavedChats, loadSavedChat, saveChat, type SavedChatSummary } from "@/lib/assistant/saved-chats"
import type { ChatUIMessage } from "@/tools"

const SAVED_CHATS_MAX = 3
const popup = (props: React.ComponentPropsWithRef<"div">) => <AssistantPopup {...props} />

const MODAL_SURFACE = "gap-3 rounded-[10px] border border-line bg-dark p-[18px] text-white"
const MODAL_BTN_SECONDARY = "inline-flex cursor-pointer items-center justify-center rounded-[8px] bg-deep px-[18px] py-[9px] text-[13px] font-semibold leading-normal text-white/85 whitespace-nowrap outline-none transition-colors hover:bg-selected hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40"
const MODAL_BTN_PRIMARY = "inline-flex cursor-pointer items-center justify-center rounded-[8px] bg-teal px-[18px] py-[9px] text-[13px] font-semibold leading-normal text-white whitespace-nowrap outline-none transition-opacity hover:bg-teal/85 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45"
const MODAL_BTN_DANGER = "inline-flex cursor-pointer items-center justify-center rounded-[8px] bg-destructive px-[18px] py-[9px] text-[13px] font-semibold leading-normal text-white whitespace-nowrap outline-none transition-opacity hover:bg-destructive/90 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45"

type Panel = null | "clear" | "saved" | "restore"

function toolCallIds(messages: unknown[]): string[] {
    return messages.flatMap(message => ((message as { parts?: { toolCallId?: string }[] }).parts ?? []).flatMap(part => part.toolCallId ? [part.toolCallId] : []))
}

export function AssistantMenu({ projectId, projectName }: { projectId: string; projectName: string }) {

    const { messages, isBusy, stop, replaceHistory } = useChatContext()
    const setReviewed = useSetAtom(graphEditReviewedProposalAtom)
    const setPending = useSetAtom(pendingAssistantPromptAtom)
    const [panel, setPanel] = useState<Panel>(null)
    const [saved, setSaved] = useState<SavedChatSummary[]>([])
    const [title, setTitle] = useState("")
    const [target, setTarget] = useState<SavedChatSummary | null>(null)
    const [busy, setBusy] = useState(false)
    const [message, setMessage] = useState("")

    useEffect(() => {
        if (panel !== "saved") return
        void listSavedChats().then(setSaved)
    }, [panel])

    // Replaces the current conversation: a new chat id, and every earlier proposal card counts as reviewed.
    async function replaceChat(next: ChatUIMessage[]) {
        if (isBusy) await stop()
        setReviewed(previous => [...new Set([...previous, ...toolCallIds(messages), ...toolCallIds(next)])])
        setPending(null)
        replaceHistory(next)
    }

    async function exportPdf() {
        setMessage("")
        try {
            const { downloadChatPdf } = await import("@/components/assistant/chat-pdf")
            await downloadChatPdf(messages, projectName)
        } catch (error) {
            toast.error(error instanceof Error && error.message === "font-missing"
                ? "PDFの日本語フォント（public/fonts/NotoSansJP-Regular.otf と Bold）がありません。"
                : "PDFを作成できませんでした。")
        }
    }

    async function save() {
        setBusy(true)
        setMessage("")
        try {
            const result = await saveChat({ projectId, title, messages })
            if (!result.ok) { setMessage(result.message); return }
            setTitle("")
            setSaved(await listSavedChats())
            setMessage("保存しました。")
        } catch {
            setMessage("通信エラーが発生しました。もう一度お試しください。")
        } finally {
            setBusy(false)
        }
    }

    async function restore() {
        if (!target) return
        setBusy(true)
        setMessage("")
        try {
            const result = await loadSavedChat({ id: target.id })
            if (!result.ok) { setMessage(result.message); return }
            await replaceChat(result.messages as ChatUIMessage[])
            setTarget(null)
            setPanel(null)
        } catch {
            setMessage("通信エラーが発生しました。もう一度お試しください。")
        } finally {
            setBusy(false)
        }
    }

    async function remove(chat: SavedChatSummary) {
        setBusy(true)
        const result = await deleteSavedChat({ id: chat.id })
        setMessage(result.ok ? "" : result.message)
        setSaved(await listSavedChats())
        setBusy(false)
    }

    const full = saved.length >= SAVED_CHATS_MAX

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={
                        <button
                            type="button"
                            aria-label="チャットのメニュー"
                            className="flex size-7 cursor-pointer items-center justify-center rounded-lg text-white/85 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50"
                        />
                    }
                >
                    <MoreVertical className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    align="end"
                    className="w-60 rounded-[10px] border border-line bg-dark p-2 text-white shadow-xl"
                    render={popup}
                >
                    <DropdownMenuItem
                        disabled={messages.length === 0}
                        onClick={() => void exportPdf()}
                        className="rounded-[6px] px-3 py-[9px] text-[13px] font-medium whitespace-nowrap text-white focus:bg-selected focus:text-white"
                    >
                        エクスポート（PDF）
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        onClick={() => { setMessage(""); setPanel("saved") }}
                        className="rounded-[6px] px-3 py-[9px] text-[13px] font-medium whitespace-nowrap text-white focus:bg-selected focus:text-white"
                    >
                        保存したチャット
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        disabled={messages.length === 0}
                        onClick={() => setPanel("clear")}
                        className="rounded-[6px] px-3 py-[9px] text-[13px] font-medium whitespace-nowrap text-destructive focus:bg-selected focus:text-destructive"
                    >
                        クリア
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <Dialog open={panel === "clear"} onOpenChange={open => !open && setPanel(null)}>
                <DialogContent render={popup} className={`${MODAL_SURFACE} sm:max-w-[480px]`}>
                    <DialogHeader className="gap-3">
                        <DialogTitle className="text-base font-semibold text-destructive">チャットをクリアしますか？</DialogTitle>
                        <DialogDescription className="text-xs leading-relaxed text-white/85">
                            この会話をすべて消して、新しいチャットを始めます<br />
                            残したい場合は先に保存してください
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="flex-row justify-end gap-2.5 sm:justify-end">
                        <button type="button" className={MODAL_BTN_SECONDARY} onClick={() => setPanel(null)}>キャンセル</button>
                        <button type="button" className={MODAL_BTN_DANGER} onClick={async () => { await replaceChat([]); setPanel(null) }}>クリアする</button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={panel === "saved"} onOpenChange={open => !open && setPanel(null)}>
                <DialogContent render={popup} className={`${MODAL_SURFACE} sm:max-w-[560px]`}>
                    <DialogHeader className="gap-2">
                        <DialogTitle className="text-base font-semibold text-white">保存したチャット</DialogTitle>
                        <DialogDescription className="text-xs text-white/85">最大{SAVED_CHATS_MAX}件まで保存できます（{saved.length}/{SAVED_CHATS_MAX}）</DialogDescription>
                    </DialogHeader>
                    <ul className="flex flex-col gap-2">
                        {saved.length === 0 && <li className="rounded-[8px] bg-selected px-3 py-2.5 text-xs text-white/65">保存したチャットはありません</li>}
                        {saved.map(chat => {
                            const other = chat.projectId !== projectId
                            return (
                                <li key={chat.id} className="flex items-center justify-between gap-3 rounded-[8px] bg-selected px-3 py-2.5">
                                    <div className="flex min-w-0 flex-col gap-0.5">
                                        <p className={`truncate text-xs font-semibold ${other ? "text-white/55" : "text-white"}`}>{chat.title}</p>
                                        <p className="truncate text-[10px] text-white/50">
                                            {chat.projectName || "削除されたプロジェクト"} ・ {new Date(chat.createdAt).toLocaleString("ja-JP")}
                                            {other ? "（別プロジェクト）" : ""}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                        <button
                                            type="button"
                                            className={MODAL_BTN_SECONDARY}
                                            disabled={other || busy}
                                            title={other ? "別のプロジェクトのチャットは復元できません" : undefined}
                                            onClick={() => setTarget(chat)}
                                        >
                                            復元
                                        </button>
                                        <button type="button" className={MODAL_BTN_SECONDARY} disabled={busy} onClick={() => void remove(chat)}>
                                            削除
                                        </button>
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                    <form className="flex flex-col gap-2.5 pt-1" onSubmit={event => { event.preventDefault(); void save() }}>
                        <label className="flex flex-col gap-2 text-xs font-medium text-white/85">
                            現在のチャットに名前を付けて保存
                            <Input
                                maxLength={40}
                                value={title}
                                onChange={event => setTitle(event.target.value)}
                                placeholder="例：最初のロードマップ相談"
                                disabled={busy}
                                className="h-[38px] rounded-[5px] border-0 bg-selected px-3 py-2.5 text-xs text-white placeholder:text-white/45 dark:bg-selected"
                            />
                        </label>
                        {message && <p role="status" className="text-xs text-white/75">{message}</p>}
                        <div className="flex items-center justify-end gap-2.5 pt-0.5">
                            <button type="button" className={MODAL_BTN_SECONDARY} onClick={() => setPanel(null)}>閉じる</button>
                            <button type="submit" className={MODAL_BTN_PRIMARY} disabled={busy || !title.trim() || messages.length === 0 || full}>
                                {full ? "保存数の上限です" : "現在のチャットを保存"}
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={target !== null} onOpenChange={open => !open && !busy && setTarget(null)}>
                <DialogContent render={popup} className={`${MODAL_SURFACE} sm:max-w-[480px]`}>
                    <DialogHeader className="gap-3">
                        <DialogTitle className="text-base font-semibold text-white">「{target?.title}」を復元しますか？</DialogTitle>
                        <DialogDescription className="text-xs leading-relaxed text-white/85">
                            今のチャットは置き換えられます<br />
                            残したい場合は先に保存してください
                        </DialogDescription>
                    </DialogHeader>
                    {message && <p role="alert" className="text-xs text-destructive">{message}</p>}
                    <DialogFooter className="flex-row justify-end gap-2.5 sm:justify-end">
                        <button type="button" className={MODAL_BTN_SECONDARY} disabled={busy} onClick={() => setTarget(null)}>キャンセル</button>
                        <button type="button" className={MODAL_BTN_PRIMARY} disabled={busy} onClick={() => void restore()}>復元する</button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )

}
