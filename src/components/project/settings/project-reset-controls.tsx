"use client";

import { previewProjectReset, resetProject, retryProjectResetEvidence, type ResetPreview, type ResetSelection } from "@/app/project/[projectId]/(ready)/settings/reset-actions";
import { projectSettingsDirtyAtom } from "@/atoms/project_settings_atoms";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { planPhaseReset } from "@/lib/phases/reset";
import { phaseHref, phaseStatusLabel, type PhaseOption } from "@/lib/phases/roadmap";
import { useAtomValue } from "jotai";
import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ActionRow, PANEL_BUTTON } from "./settings-parts";

type Props = {
    projectId: string;
    projectName: string;
    phases: PhaseOption[];
    hasOpenTask: boolean;
    ready: boolean;
    cleanupPending: boolean;
};

/**
 * The two resets of the action tab (フェーズの最初に戻す, プロジェクトを完全にリセット), their dialog
 * (Figma `PhaseReset` / `FullReset`) and the cleanup banner (Figma `Banner / MaterialAndResetStatus`, ResetCleanupPending).
 */
export default function ProjectResetControls({ projectId, projectName, phases, hasOpenTask, ready, cleanupPending }: Props) {
    const router = useRouter();
    const settingsDirty = useAtomValue(projectSettingsDirtyAtom);
    const [mode, setMode] = useState<ResetSelection["mode"] | null>(null);
    const [phaseId, setPhaseId] = useState<string | null>(null);
    const [confirmedName, setConfirmedName] = useState("");
    const [preview, setPreview] = useState<ResetPreview | null>(null);
    const [busy, setBusy] = useState(false);
    const [pending, setPending] = useState(cleanupPending);
    const [message, setMessage] = useState("");
    const requestId = useRef<string | null>(null);
    const locked = useRef(false);
    const eligible = phases.filter(phase => phase.status === "active" || phase.status === "completed");
    const selected = mode === "full" ? { mode } : mode === "phase" && phaseId ? { mode, phaseId } : null;
    const scope = selected ? planPhaseReset(phases, selected) : null;
    const affected = scope ? phases.filter(phase => scope.clearWorkIn.includes(phase.id)) : [];
    const blocked = mode === "phase" && Boolean(preview?.unattributed_count);
    const unavailable = !ready || hasOpenTask || settingsDirty;

    function clearPreview() {
        setPreview(null);
        setConfirmedName("");
        setMessage("");
        requestId.current = null;
    }

    function open(nextMode: ResetSelection["mode"]) {
        clearPreview();
        setPhaseId(eligible.find(phase => phase.status === "active")?.id ?? eligible.at(-1)?.id ?? null);
        setMode(nextMode);
    }

    async function review() {
        if (!selected || unavailable || locked.current) return;
        locked.current = true;
        setBusy(true);
        clearPreview();
        try {
            const result = await previewProjectReset(projectId, selected);
            if (result.ok) setPreview(result.preview);
            else setMessage(result.message);
        } catch {
            setMessage("リセットの内容を読み込めませんでした。もう一度お試しください。");
        } finally {
            locked.current = false;
            setBusy(false);
        }
    }

    async function execute() {
        if (!selected || !preview || unavailable || blocked || locked.current || confirmedName.trim() !== projectName.trim()) return;
        locked.current = true;
        setBusy(true);
        setMessage("");
        requestId.current ??= crypto.randomUUID();
        try {
            const result = await resetProject(projectId, { selected, confirmedName, preview, requestId: requestId.current });
            if (!result.ok) {
                setMessage(result.message);
                setPreview(null);
                return;
            }
            setMode(null);
            setPending(result.cleanupPending);
            toast.success("プロジェクトをリセットしました。", result.cleanupPending
                ? { description: "証拠ファイルの削除が残っています。設定からやり直せます。" } : undefined);
            router.replace(selected.mode === "full" ? phaseHref(projectId, "roadmap") : phaseHref(projectId, "tree", selected.phaseId));
        } catch {
            setMessage("リセットの結果を確認できませんでした。同じ内容でもう一度お試しください。");
        } finally {
            locked.current = false;
            setBusy(false);
        }
    }

    return (
        <>

            { pending && (
                <div role="status" className="flex flex-col items-start gap-2 rounded-lg border border-amber/65 bg-selected p-3">
                    <p className="text-[13px] font-semibold text-amber">リセット済みの証拠ファイルの削除が残っています</p>
                    <p className="text-[11px] text-white/80">時間をおいて再試行できます</p>
                    <Button size="modal" variant="secondary" disabled={busy} onClick={async () => {
                        setBusy(true);
                        try {
                            const result = await retryProjectResetEvidence(projectId);
                            setPending(result.pending);
                            if (result.pending) toast.error("削除が残っています。時間をおいてもう一度お試しください。");
                            else toast.success("証拠ファイルを削除しました。");
                        } catch {
                            toast.error("削除の状況を確認できませんでした。");
                        } finally { setBusy(false); }
                    }}>削除を再試行</Button>
                </div>
            ) }

            <ActionRow title="フェーズの最初に戻す" description="選んだフェーズのツリーを残し、その時点からやり直します。">
                <Button variant="destructive" className={PANEL_BUTTON} disabled={unavailable || eligible.length === 0} onClick={() => open("phase")}><RotateCcw/> フェーズを選ぶ</Button>
            </ActionRow>

            <ActionRow title="プロジェクトを完全にリセット" description="マテリアルと設定を残し、ロードマップの作成からやり直します。">
                <Button variant="destructive" className={PANEL_BUTTON} disabled={unavailable} onClick={() => open("full")}><RotateCcw/> 完全リセット</Button>
            </ActionRow>

            { settingsDirty && <p className="text-sm text-white/70">設定を保存してからリセットしてください。</p> }
            { !ready && <p className="text-sm text-white/70">現在、リセットは利用できません。</p> }

            <Dialog open={mode !== null} onOpenChange={open => { if (!open && !busy) setMode(null); }}>
                <DialogContent className={mode === "full" ? "sm:max-w-[520px]" : "sm:max-w-[540px]"}>
                    <DialogHeader>
                        <DialogTitle className={mode === "full" ? "text-destructive" : undefined}>{mode === "full" ? "プロジェクトを完全にリセット" : "フェーズの最初に戻す"}</DialogTitle>
                        <DialogDescription className="text-xs leading-relaxed text-white/85">{mode === "full"
                            ? <>マテリアルと設定を残し、ロードマップの作成からやり直します<br/>記録とアイテムを削除します　最初の仲間はLv.1に戻り、ほかの仲間は削除されます</>
                            : <>選んだフェーズの進捗を消去します<br/>以降に進めたフェーズは予定に戻り、仲間と解放の履歴は残ります</>}</DialogDescription>
                    </DialogHeader>
                    {mode === "phase" && <div className="grid gap-1.5">
                        <label htmlFor="reset-phase-picker" className="text-xs font-medium text-white/85">戻すフェーズ</label>
                        <Select value={phaseId} disabled={busy} onValueChange={id => { setPhaseId(id); clearPreview(); }}>
                            <SelectTrigger id="reset-phase-picker" className="h-10 w-full max-w-full">
                                <SelectValue>{eligible.find(phase => phase.id === phaseId)?.title ?? "選択してください"}</SelectValue>
                            </SelectTrigger>
                            <SelectContent alignItemWithTrigger={false}>
                                {eligible.map(phase => <SelectItem key={phase.id} value={phase.id}>{phase.title}（{phaseStatusLabel(phase)}）</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>}
                    <form className="flex flex-col gap-3" onSubmit={event => { event.preventDefault(); void (preview ? execute() : review()); }}>
                        {preview && <div className="flex flex-col gap-1 rounded-lg bg-selected px-3 py-2.5 text-xs" aria-live="polite">
                            <p className="font-medium text-white/90">対象 {preview.phase_count}フェーズ ・ 削除される記録 {preview.record_count}件</p>
                            {mode === "phase" && <>
                                <ul className="list-disc pl-5 text-white/75">{affected.map(phase => <li key={phase.id}>{phase.title}</li>)}</ul>
                                <p className="font-semibold text-amber">対象タスクの獲得XP：{preview.task_xp.toLocaleString("ja-JP")} XP</p>
                            </>}
                            {blocked && <p className="text-destructive">付与先を確認できない旧記録が{preview.unattributed_count}件あるため、このフェーズからはリセットできません。</p>}
                        </div>}
                        {preview && !blocked && <div className="grid gap-1.5">
                            <label htmlFor="reset-confirm-name" className="text-xs font-medium text-white/85">確認のため「{projectName}」と入力してください</label>
                            <Input id="reset-confirm-name" value={confirmedName} onChange={event => setConfirmedName(event.target.value)}
                                disabled={busy} required className="h-10 rounded-[5px] border-0 bg-selected text-[13px]"/>
                        </div>}
                        {message && <p role="alert" className="text-xs text-destructive">{message}</p>}
                        <DialogFooter className="gap-2.5">
                            <Button type="button" size="modal" variant="secondary" disabled={busy} onClick={() => setMode(null)}>キャンセル</Button>
                            {preview ? <Button type="submit" size="modal" variant="destructive"
                                disabled={busy || blocked || unavailable || confirmedName.trim() !== projectName.trim()}>リセットする</Button>
                                : <Button type="submit" size="modal" disabled={busy || !scope || unavailable}>リセット内容を確認</Button>}
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
