"use client";

import { deleteProject } from "@/app/project/[projectId]/(ready)/settings/serverActions";
import { projectSettingsDirtyAtom } from "@/atoms/project_settings_atoms";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorText } from "@/lib/errors/display";
import { projectStatusLabel } from "@/lib/phases/lifecycle";
import type { PhaseOption } from "@/lib/phases/roadmap";
import { cn } from "@/lib/utils";
import { useSetAtom } from "jotai";
import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import ProjectResetControls from "./project-reset-controls";
import { ActionRow, PANEL_BUTTON } from "./settings-parts";
import { STATUS_LABEL, statusOptions, type LifecycleDialog } from "./use-project-lifecycle";

type Props = {
    project: Project;
    hasActiveTask: boolean;
    hasActivePhase: boolean;
    phases: PhaseOption[];
    resetReady: boolean;
    cleanupPending: boolean;
    openLifecycle: ( dialog: LifecycleDialog ) => void;
};

/** Figma `Page / Project / Settings / Action`: resets, 夢とプロジェクトの状態 and the delete row, with their dialogs. */
export default function SettingsActionTab( { project, hasActiveTask, hasActivePhase, phases, resetReady, cleanupPending, openLifecycle }: Props ) {

    const router = useRouter();
    const setSettingsDirty = useSetAtom( projectSettingsDirtyAtom );

    const [ deleteOpen, setDeleteOpen ] = useState( false );
    const [ busy, setBusy ] = useState( false );
    const [ confirmName, setConfirmName ] = useState( "" );

    const matches = confirmName.trim() === project.name.trim();
    const mismatch = confirmName !== "" && !matches;

    const closeDelete = () => { if( busy ) return; setDeleteOpen( false ); setConfirmName( "" ); };

    const onDelete = async () => {

        setBusy( true );

        try {

            const result = await deleteProject( project.id, confirmName );

            if( !result.ok ) { toast.error( result.message, { position: "top-left" } ); setBusy( false ); return; }

            toast.success( `「${project.name}」を削除しました`, { position: "top-left" } );
            // nothing left to save, so leave without the unsaved-changes prompt
            setSettingsDirty( false );
            router.replace( "/dashboard" );

        } catch( e ) {

            toast.error( errorText( e ), { position: "top-left" } );
            setBusy( false );

        }

    };

    return (
        <div className="flex flex-col gap-8">

            <ProjectResetControls projectId={project.id} projectName={project.name} phases={phases}
                hasOpenTask={hasActiveTask} ready={resetReady} cleanupPending={cleanupPending}/>

            <ActionRow title="夢とプロジェクトの状態" description={`状態：${projectStatusLabel[ project.status ]} ・ 一時停止 / 完了 / アーカイブの切り替えと夢の編集`}>
                { statusOptions( project.status ).map( option => option === "completed" && hasActivePhase && !hasActiveTask
                    ? <Button key={option} size="modal" variant="secondary" nativeButton={false} render={<Link href={`/project/${project.id}/roadmap/review?outcome=complete_project`}/>}>{STATUS_LABEL[ option ]}</Button>
                    : <Button key={option} size="modal" variant="secondary" disabled={hasActiveTask} onClick={() => openLifecycle( option )}>{STATUS_LABEL[ option ]}</Button> ) }
                <Button className={cn( PANEL_BUTTON, "w-auto px-5" )} disabled={hasActiveTask} onClick={() => openLifecycle( "dream" )}><Pencil/> 夢を編集</Button>
            </ActionRow>

            { hasActiveTask && <p className="-mt-4 text-sm text-white/70">タスクとレポートを完了してから、状態や夢を変更できます。</p> }

            <ActionRow title="プロジェクトを削除" description="プロジェクトとすべてのデータを完全に削除します">
                <Button variant="destructive" className={PANEL_BUTTON} disabled={hasActiveTask} onClick={() => setDeleteOpen( true )}><Trash2/> 削除</Button>
            </ActionRow>

            <Dialog open={deleteOpen} onOpenChange={o => { if( !o ) closeDelete(); }}>
                <DialogContent className="gap-3.5 px-5 py-[18px] sm:max-w-[520px]">

                    <DialogHeader>
                        <DialogTitle>プロジェクトを削除しますか？</DialogTitle>
                    </DialogHeader>

                    <p className="text-xs leading-normal text-white/80">目標ツリー、記録、マテリアル（アップロードしたファイルを含む）、キャラクターがすべて削除されます。元に戻すことはできません。</p>

                    <label htmlFor="settings-delete-confirm" className="text-xs leading-normal text-white/80">確認のため、プロジェクト名「{project.name}」を{ mismatch ? "正確に" : "" }入力してください</label>
                    <input id="settings-delete-confirm" value={confirmName} onChange={e => setConfirmName( e.target.value )} disabled={busy}
                        aria-invalid={mismatch || undefined}
                        autoComplete="off" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"
                        className={cn( "h-[38px] w-full rounded-md border-[1.5px] bg-surface-row px-3 text-[13px] text-white outline-none", mismatch ? "border-destructive" : "border-field/65 focus-visible:border-teal" )}/>
                    { mismatch && <p role="alert" className="text-xs text-destructive">プロジェクト名が一致しません。正確に入力してください</p> }

                    <DialogFooter className="gap-2.5">
                        <Button size="modal" variant="secondary" onClick={closeDelete} disabled={busy}>キャンセル</Button>
                        <Button size="modal" variant="destructive" onClick={onDelete} disabled={busy || !matches}>{ busy ? "削除中..." : "削除する" }</Button>
                    </DialogFooter>

                </DialogContent>
            </Dialog>

        </div>
    );

}
