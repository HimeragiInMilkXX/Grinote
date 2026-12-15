"use client"

import { useEffect, useState } from "react"
import { useSetAtom } from "jotai"
import { toast } from "sonner"
import { Download, FolderOpen, MoreVertical, Save, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { AssistantPopup } from "@/components/assistant/theme-provider"
import { assistantHistoryAtom, useChatContext } from "@/providers/chat-provider"
import { graphEditReviewedProposalAtom } from "@/atoms/graph_edit_reviewed_proposal_atom"
import { pendingAssistantPromptAtom } from "@/atoms/pending_assistant_prompt_atom"
import { deleteSavedChat, listSavedChats, loadSavedChat, saveChat, type SavedChatSummary } from "@/lib/assistant/saved-chats"
import type { ChatUIMessage } from "@/tools"

const SAVED_CHATS_MAX = 3
const popup = (props: React.ComponentPropsWithRef<"div">) => <AssistantPopup {...props} />

type Panel = null | "clear" | "saved" | "restore"

function toolCallIds(messages: unknown[]): string[] {
    return messages.flatMap(message => ((message as { parts?: { toolCallId?: string }[] }).parts ?? []).flatMap(part => part.toolCallId ? [part.toolCallId] : []))
}

export function AssistantMenu({ projectId, projectName }: { projectId: string; projectName: string }) {

    const { messages, isBusy, stop } = useChatContext()
    const setHistory = useSetAtom(assistantHistoryAtom)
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
        setHistory({ id: crypto.randomUUID(), messages: next })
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
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="チャットのメニュー" />}><MoreVertical /></DropdownMenuTrigger>
                <DropdownMenuContent align="end" render={popup}>
                    <DropdownMenuItem disabled={messages.length === 0} onClick={() => void exportPdf()}><Download />エクスポート（PDF）</DropdownMenuItem>
                    <DropdownMenuItem disabled={messages.length === 0} onClick={() => setPanel("clear")}><Trash2 />クリア</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => { setMessage(""); setPanel("saved") }}><FolderOpen />保存したチャット</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <Dialog open={panel === "clear"} onOpenChange={open => !open && setPanel(null)}>
                <DialogContent render={popup}>
                    <DialogHeader>
                        <DialogTitle>チャットをクリアしますか？</DialogTitle>
                        <DialogDescription>この会話をすべて消して、新しいチャットを始めます。残したい場合は先に保存してください。</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setPanel(null)}>キャンセル</Button>
                        <Button variant="destructive" onClick={async () => { await replaceChat([]); setPanel(null) }}>クリアする</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={panel === "saved"} onOpenChange={open => !open && setPanel(null)}>
                <DialogContent render={popup} className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>保存したチャット</DialogTitle>
                        <DialogDescription>最大{SAVED_CHATS_MAX}件まで保存できます（{saved.length}/{SAVED_CHATS_MAX}）。</DialogDescription>
                    </DialogHeader>
                    <ul className="grid gap-2">
                        {saved.length === 0 && <li className="text-sm text-muted-foreground">保存したチャットはありません。</li>}
                        {saved.map(chat => {
                            const other = chat.projectId !== projectId
                            return (
                                <li key={chat.id} className="grid gap-1 rounded-lg border p-2 text-sm">
                                    <p className="font-medium wrap-anywhere">{chat.title}</p>
                                    <p className="text-xs text-muted-foreground">{chat.projectName || "削除されたプロジェクト"}・{new Date(chat.createdAt).toLocaleString("ja-JP")}</p>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button size="sm" variant="outline" disabled={other || busy} onClick={() => setTarget(chat)}>復元</Button>
                                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove(chat)}>削除</Button>
                                        {other && <span className="text-xs text-muted-foreground">別のプロジェクトのチャットは復元できません</span>}
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                    <form className="grid gap-2 border-t pt-3" onSubmit={event => { event.preventDefault(); void save() }}>
                        <label className="grid gap-1 text-sm font-medium">現在のチャットに名前を付けて保存
                            <Input maxLength={40} value={title} onChange={event => setTitle(event.target.value)} placeholder="例：最初のロードマップ相談" disabled={busy} />
                        </label>
                        <Button type="submit" className="justify-self-start" disabled={busy || !title.trim() || messages.length === 0 || full}><Save />{full ? "保存数の上限です" : "現在のチャットを保存"}</Button>
                    </form>
                    {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
                </DialogContent>
            </Dialog>

            <Dialog open={target !== null} onOpenChange={open => !open && !busy && setTarget(null)}>
                <DialogContent render={popup}>
                    <DialogHeader>
                        <DialogTitle>「{target?.title}」を復元しますか？</DialogTitle>
                        <DialogDescription>今のチャットは置き換えられます。残したい場合は先に保存してください。</DialogDescription>
                    </DialogHeader>
                    {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
                    <DialogFooter>
                        <Button variant="outline" disabled={busy} onClick={() => setTarget(null)}>キャンセル</Button>
                        <Button disabled={busy} onClick={() => void restore()}>復元する</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )

}
