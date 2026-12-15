"use client";

import { previewProjectReset, resetProject, retryProjectResetEvidence, type ResetPreview, type ResetSelection } from "@/app/project/[projectId]/(ready)/settings/reset-actions";
import { projectSettingsDirtyAtom } from "@/atoms/project_settings_atoms";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { planPhaseReset } from "@/lib/phases/reset";
import { phaseHref, phaseStatusLabel, type PhaseOption } from "@/lib/phases/roadmap";
import { useAtomValue } from "jotai";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

type Props = {
    projectId: string;
    projectName: string;
    phases: PhaseOption[];
    hasOpenTask: boolean;
    ready: boolean;
    cleanupPending: boolean;
};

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
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                    <p className="font-medium">フェーズの最初に戻す</p>
                    <p className="text-muted-foreground">選んだフェーズのツリーを残し、その時点からやり直します。</p>
                </div>
                <Button variant="outline" disabled={unavailable || eligible.length === 0} onClick={() => open("phase")}>フェーズを選ぶ</Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                    <p className="font-medium">プロジェクトを完全にリセット</p>
                    <p className="text-muted-foreground">マテリアルと設定を残し、ロードマップの作成からやり直します。</p>
                </div>
                <Button variant="outline" disabled={unavailable} onClick={() => open("full")}>完全リセット</Button>
            </div>
            {settingsDirty && <p className="text-xs text-muted-foreground">設定を保存してからリセットしてください。</p>}
            {!ready && <p className="text-xs text-muted-foreground">現在、リセットは利用できません。</p>}
            {pending && <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">リセット済みの証拠ファイルの削除が残っています。</p>
                <Button variant="outline" size="sm" disabled={busy} onClick={async () => {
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
            </div>}
            <Dialog open={mode !== null} onOpenChange={open => { if (!open && !busy) setMode(null); }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{mode === "full" ? "プロジェクトを完全にリセット" : "フェーズの最初に戻す"}</DialogTitle>
                        <DialogDescription>{mode === "full"
                            ? "記録とアイテムを削除します。最初の仲間はLv.1に戻り、ほかの仲間は削除されます。"
                            : "選んだフェーズの進捗を消去します。以降に進めたフェーズは予定に戻り、仲間と解放の履歴は残ります。"}</DialogDescription>
                    </DialogHeader>
                    {mode === "phase" && <Field>
                        <FieldLabel htmlFor="reset-phase-picker">戻すフェーズ</FieldLabel>
                        <Select value={phaseId} disabled={busy} onValueChange={id => { setPhaseId(id); clearPreview(); }}>
                            <SelectTrigger id="reset-phase-picker" className="max-w-full">
                                <SelectValue>{eligible.find(phase => phase.id === phaseId)?.title ?? "選択してください"}</SelectValue>
                            </SelectTrigger>
                            <SelectContent alignItemWithTrigger={false}>
                                {eligible.map(phase => <SelectItem key={phase.id} value={phase.id}>{phase.title}（{phaseStatusLabel(phase)}）</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </Field>}
                    <form className="flex flex-col gap-3" onSubmit={event => { event.preventDefault(); void (preview ? execute() : review()); }}>
                        {preview && <div className="space-y-2 rounded-lg border p-3 text-sm" aria-live="polite">
                            <p>対象 {preview.phase_count}フェーズ ・ 削除される記録 {preview.record_count}件</p>
                            {mode === "phase" && <>
                                <ul className="list-disc pl-5">{affected.map(phase => <li key={phase.id}>{phase.title}</li>)}</ul>
                                <p>対象タスクの獲得XP：{preview.task_xp.toLocaleString("ja-JP")} XP</p>
                            </>}
                            {blocked && <p className="text-destructive">付与先を確認できない旧記録が{preview.unattributed_count}件あるため、このフェーズからはリセットできません。</p>}
                        </div>}
                        {preview && !blocked && <Field>
                            <FieldLabel htmlFor="reset-confirm-name">確認のため「{projectName}」と入力してください</FieldLabel>
                            <Input id="reset-confirm-name" value={confirmedName} onChange={event => setConfirmedName(event.target.value)}
                                autoComplete="off" disabled={busy} required/>
                        </Field>}
                        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
                        <DialogFooter>
                            <Button type="button" variant="outline" disabled={busy} onClick={() => setMode(null)}>キャンセル</Button>
                            {preview ? <Button type="submit" variant="destructive"
                                disabled={busy || blocked || unavailable || confirmedName.trim() !== projectName.trim()}>リセットする</Button>
                                : <Button type="submit" disabled={busy || !scope || unavailable}>リセット内容を確認</Button>}
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
