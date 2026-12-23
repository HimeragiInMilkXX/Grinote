"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { updateProjectDream, updateProjectLifecycle } from "@/app/project/[projectId]/(ready)/settings/lifecycle-actions";
import { phaseHref } from "@/lib/phases/roadmap";
import type { ProjectStatus } from "@/lib/phases/types";

export type LifecycleDialog = ProjectStatus | "dream";

/** Title and confirm text of the status dialogs (Figma `Dialog / Settings / StatusChangeConfirm`). */
export const STATUS_LABEL: Record<ProjectStatus, string> = {
    active: "プロジェクトを再開",
    paused: "一時停止",
    completed: "プロジェクトを完了",
    archived: "アーカイブ",
};

const STATUS_DESCRIPTION: Record<ProjectStatus, [ string, string ]> = {
    active: [ "作業を再開します", "進行中または次に予定されたフェーズから続けられます" ],
    paused: [ "一時停止中は作業を始められません", "連続作業日数は停止期間中も維持されます" ],
    completed: [ "プロジェクトを完了します", "これまでの作業記録は閲覧できます" ],
    archived: [ "作業を止め、プロジェクト一覧のアーカイブに移します", "設定から再開できます" ],
};

/** The states a project can be moved to from its current one. */
export const statusOptions = ( status: ProjectStatus ): ProjectStatus[] =>
    status === "active" ? [ "paused", "completed", "archived" ] : status === "archived" ? [ "active" ] : [ "active", "archived" ];

/**
 * The dream editor and the four status confirmations (Figma `EditDreamAndStatus`, `StatusChangeConfirm`).
 * Both the goal tab and the action tab open them: call `open(...)` and render `dialogs` once.
 */
export function useProjectLifecycle( project: Project ): { open: ( value: LifecycleDialog ) => void; dialogs: ReactNode } {

    const router = useRouter();
    const [ dialog, setDialog ] = useState<LifecycleDialog | null>( null );
    const [ dream, setDream ] = useState( project.final_goal );
    const [ pending, setPending ] = useState( false );
    const [ error, setError ] = useState( "" );
    const request = useRef<{ key: string; id: string } | null>( null );
    const trigger = useRef<HTMLElement | null>( null );

    function open( value: LifecycleDialog ) {
        trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setError( "" );
        setDream( project.final_goal );
        setDialog( value );
    }

    async function apply() {

        if( !dialog ) return;

        const key = JSON.stringify( [ dialog, project.roadmap_version, dialog === "dream" ? dream : null ] );
        if( request.current?.key !== key ) request.current = { key, id: crypto.randomUUID() };

        setError( "" );
        setPending( true );

        try {

            const params = { projectId: project.id, version: project.roadmap_version, requestId: request.current.id };
            const result = dialog === "dream" ? await updateProjectDream( { ...params, dream } ) : await updateProjectLifecycle( { ...params, status: dialog } );

            if( !result.ok ) {
                setError( result.message );
                if( "conflict" in result && result.conflict ) router.refresh();
                return;
            }

            request.current = null;
            setDialog( null );
            if( dialog === "active" ) router.push( phaseHref( project.id, "roadmap" ) );

        } catch {

            setError( "通信エラーが発生しました。もう一度お試しください。" );

        } finally {

            setPending( false );

        }

    }

    const dialogs = (
        <Dialog open={dialog !== null} onOpenChange={open => { if( !open && !pending ) setDialog( null ); }}>
            <DialogContent showCloseButton={!pending} finalFocus={() => trigger.current?.isConnected ? trigger.current : null}
                className={dialog === "dream" ? "sm:max-w-[560px]" : "sm:max-w-[380px]"}>

                <DialogHeader>
                    <DialogTitle>{ dialog === "dream" ? "夢を編集" : dialog && STATUS_LABEL[ dialog ] }</DialogTitle>
                    <DialogDescription className="text-xs leading-relaxed text-white/85">
                        { dialog === "dream"
                            ? <>プロジェクトの最終目標を変更します<br/>進行中のフェーズとの整合を確認してください</>
                            : dialog && <>{STATUS_DESCRIPTION[ dialog ][ 0 ]}<br/>{STATUS_DESCRIPTION[ dialog ][ 1 ]}</> }
                    </DialogDescription>
                </DialogHeader>

                <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void apply(); }}>

                    { dialog === "dream" && (
                        <label className="grid gap-1.5">
                            <span className="text-[13px] font-medium text-white/85">夢</span>
                            <Textarea required maxLength={4000} value={dream} disabled={pending} onChange={event => setDream( event.target.value )}
                                className="min-h-[88px] rounded-[5px] border-0 bg-selected px-3 py-2.5 text-[13px]"/>
                        </label>
                    ) }

                    { error && <p role="alert" className="text-xs text-destructive">{error}</p> }

                    <DialogFooter className="gap-2.5">
                        <Button type="button" size="modal" variant="secondary" disabled={pending} onClick={() => setDialog( null )}>キャンセル</Button>
                        <Button type="submit" size="modal" disabled={pending}>{ pending ? "更新中…" : dialog === "dream" ? "保存" : "確定する" }</Button>
                    </DialogFooter>

                </form>

            </DialogContent>
        </Dialog>
    );

    return { open, dialogs };

}
