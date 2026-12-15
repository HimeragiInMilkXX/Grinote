"use client"

import { errorText } from "@/lib/errors/display";
import { deleteProject } from "@/app/project/[projectId]/(ready)/settings/serverActions";
import { projectSettingsDirtyAtom } from "@/atoms/project_settings_atoms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSetAtom } from "jotai";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PhaseOption } from "@/lib/phases/roadmap";
import ProjectResetControls from "./project-reset-controls";
import { toast } from "sonner";

type Props = {

    projectId: string;
    projectName: string;
    hasActiveTask: boolean;
    phases: PhaseOption[];
    resetReady: boolean;
    cleanupPending: boolean;

}

const ProjectDangerZone = ( { projectId, projectName, hasActiveTask, phases, resetReady, cleanupPending }: Props ) => {

    const router = useRouter();
    const setSettingsDirty = useSetAtom( projectSettingsDirtyAtom );

    const [ open, setOpen ] = useState<"delete" | null>( null );
    const [ busy, setBusy ] = useState( false );
    const [ confirmName, setConfirmName ] = useState( "" );

    const close = () => { if( busy ) return; setOpen( null ); setConfirmName( "" ); }

    const onDelete = async () => {

        setBusy( true );

        try {

            const result = await deleteProject( projectId, confirmName );

            if( !result.ok ) { toast.error( result.message, { position: "top-left" } ); setBusy( false ); return; }

            toast.success( `「${projectName}」を削除しました`, { position: "top-left" } );
            // nothing left to save, so leave without the unsaved-changes prompt
            setSettingsDirty( false );
            router.replace( "/dashboard" );

        } catch( e ) {

            toast.error( errorText( e ), { position: "top-left" } );
            setBusy( false );

        }

    }

    return (

        <Card className="w-full ring-destructive/30">

            <CardHeader>
                <CardTitle className="text-lg text-destructive"> 危険な操作 </CardTitle>
                <CardDescription> { hasActiveTask ? "タスク実行中（レポート未提出を含む）はリセット・削除できません。" : "これらの操作は元に戻せません。" } </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">

                <ProjectResetControls projectId={projectId} projectName={projectName} phases={phases}
                    hasOpenTask={hasActiveTask} ready={resetReady} cleanupPending={cleanupPending}/>

                <div className="flex items-center justify-between gap-4">
                    <div className="text-sm">
                        <p className="font-medium"> プロジェクトを削除 </p>
                        <p className="text-muted-foreground"> プロジェクトとすべてのデータを完全に削除します。 </p>
                    </div>
                    <Button variant="destructive" disabled={hasActiveTask} onClick={() => setOpen( "delete" )}> <Trash2/> 削除 </Button>
                </div>

            </CardContent>

            <Dialog open={open === "delete"} onOpenChange={ o => { if( !o ) close() } }>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle> プロジェクトを削除しますか？ </DialogTitle>
                        <DialogDescription> 目標ツリー、記録、マテリアル（アップロードしたファイルを含む）、キャラクターがすべて削除されます。元に戻すことはできません。 </DialogDescription>
                    </DialogHeader>
                    <Field>
                        <FieldLabel htmlFor="settings-delete-confirm"> 確認のため、プロジェクト名「{ projectName }」を入力してください </FieldLabel>
                        <Input id="settings-delete-confirm" value={confirmName} onChange={e => setConfirmName( e.target.value )} autoComplete="off" disabled={busy}/>
                    </Field>
                    <DialogFooter>
                        <Button variant="outline" onClick={close} disabled={busy}> キャンセル </Button>
                        <Button variant="destructive" onClick={onDelete} disabled={busy || confirmName.trim() !== projectName.trim()}> { busy ? "削除中..." : "削除する" } </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </Card>

    )

}

export default ProjectDangerZone
