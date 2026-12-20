"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { updateProjectDream, updateProjectLifecycle } from "@/app/project/[projectId]/(ready)/settings/lifecycle-actions";
import { projectStatusLabel } from "@/lib/phases/lifecycle";
import { phaseHref } from "@/lib/phases/roadmap";
import type { ProjectStatus } from "@/lib/phases/types";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

const labels: Record<ProjectStatus, string> = {
    active: "プロジェクトを再開",
    paused: "一時停止",
    completed: "プロジェクトを完了",
    archived: "アーカイブ",
};
const statusDescription: Record<ProjectStatus, string> = {
    active: "作業を再開します。進行中または次に予定されたフェーズから続けられます。",
    paused: "一時停止中は作業を始められません。連続作業日数は停止期間中も維持されます。",
    completed: "プロジェクトを完了します。これまでの作業記録は閲覧できます。",
    archived: "作業を止め、プロジェクト一覧のアーカイブに移します。設定から再開できます。",
};

export function ProjectLifecyclePanel({ project, hasActiveTask, hasActivePhase }: {
    project: Project; hasActiveTask: boolean; hasActivePhase: boolean;
}) {
    const router = useRouter();
    const [dialog, setDialog] = useState<ProjectStatus | "dream" | null>(null);
    const [dream, setDream] = useState(project.final_goal);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const request = useRef<{ key: string; id: string } | null>(null);
    const trigger = useRef<HTMLElement | null>(null);
    const status = project.status;
    const options: ProjectStatus[] = status === "active" ? ["paused", "completed", "archived"]
        : status === "archived" ? ["active"] : ["active", "archived"];

    function open(value: ProjectStatus | "dream") {
        trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setError("");
        setDream(project.final_goal);
        setDialog(value);
    }

    async function apply() {
        if (!dialog) return;
        const key = JSON.stringify([dialog, project.roadmap_version, dialog === "dream" ? dream : null]);
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
        setError("");
        setPending(true);
        try {
            const params = { projectId: project.id, version: project.roadmap_version, requestId: request.current.id };
            const result = dialog === "dream" ? await updateProjectDream({ ...params, dream })
                : await updateProjectLifecycle({ ...params, status: dialog });
            if (!result.ok) {
                setError(result.message);
                if ("conflict" in result && result.conflict) router.refresh();
                return;
            }
            request.current = null;
            setDialog(null);
            if (dialog === "active") router.push(phaseHref(project.id, "roadmap"));
        } catch {
            setError("通信エラーが発生しました。もう一度お試しください。");
        } finally {
            setPending(false);
        }
    }

    return (
        <Card>
            <CardHeader><CardTitle>夢とプロジェクトの状態</CardTitle></CardHeader>
            <CardContent className="grid gap-3">
                <section className="grid gap-2">
                    <h2 className="text-sm font-medium">夢</h2>
                    <p className="whitespace-pre-wrap wrap-anywhere text-sm">{stripTrailingPeriods(project.final_goal)}</p>
                    <Button className="justify-self-start" size="sm" variant="outline" disabled={hasActiveTask} onClick={() => open("dream")}>夢を編集</Button>
                </section>
                <div className="grid gap-2 border-t pt-3">
                    <p className="text-sm">状態　<strong>{projectStatusLabel[status]}</strong></p>
                    {hasActiveTask && <p className="text-sm text-muted-foreground">タスクとレポートを完了してから、状態や夢を変更できます。</p>}
                    <div className="flex flex-wrap gap-2">
                        {options.map(option => option === "completed" && hasActivePhase && !hasActiveTask
                            ? <Button key={option} size="sm" variant="outline" nativeButton={false} render={<Link href={`/project/${project.id}/roadmap/review?outcome=complete_project`}/>}>{labels[option]}</Button>
                            : <Button key={option} size="sm" variant="outline" disabled={hasActiveTask} onClick={() => open(option)}>{labels[option]}</Button>)}
                    </div>
                </div>
            </CardContent>
            <Dialog open={dialog !== null} onOpenChange={open => { if (!open && !pending) setDialog(null); }}>
                <DialogContent showCloseButton={!pending} finalFocus={() => trigger.current?.isConnected ? trigger.current : null}>
                    <DialogHeader>
                        <DialogTitle>{dialog === "dream" ? "夢を編集" : dialog && labels[dialog]}</DialogTitle>
                        {dialog && dialog !== "dream" && <DialogDescription>{statusDescription[dialog]}</DialogDescription>}
                    </DialogHeader>
                    <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void apply(); }}>
                        {dialog === "dream" && <Textarea aria-label="夢" required maxLength={4000} value={dream} disabled={pending} onChange={event => setDream(event.target.value)}/>}
                        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                        <DialogFooter>
                            <Button variant="outline" type="button" disabled={pending} onClick={() => setDialog(null)}>キャンセル</Button>
                            <Button type="submit" disabled={pending}>{pending ? "更新中…" : dialog === "dream" ? "保存" : "確定する"}</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </Card>
    );
}
