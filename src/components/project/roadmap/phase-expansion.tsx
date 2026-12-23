"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { setExpansionPrompt } from "@/app/project/[projectId]/(ready)/roadmap/serverActions";
import type { ExpansionScope, PhaseExpansionState } from "@/lib/phases/expansion";
import { PhaseCountPicker } from "./phase-count-picker";
import { usePhaseAssistant } from "./phase-assistant";

function useExpansion( projectId: string, scope?: ExpansionScope ) {
    const ask = usePhaseAssistant();
    const router = useRouter();
    const [ busy, setBusy ] = useState( false );
    const [ error, setError ] = useState( "" );

    async function apply( action: "open" | "dismiss", count: number ) {
        setBusy( true );
        setError( "" );
        try {
            if( scope ) {
                const result = await setExpansionPrompt( { projectId, ...scope, action } );
                if( !result.ok ) { setError( result.message ); return false; }
            }
            if( action === "open" ) {
                ask( {
                    projectId,
                    context: { page: "roadmap_counselling", phase_count: count },
                    text: `夢とこれまでのフェーズを確認し、追加フェーズを${count}件提案してください。propose_phases の expansion を使い、今後のフェーズの到達目標と完了の目安を示してください。確認後に承認します。`,
                }, { drawer: false } );
                router.push( `/project/${projectId}/roadmap-counselling?mode=add` );
            }
            return true;
        } catch {
            setError( "通信エラーが発生しました。もう一度お試しください。" );
            return false;
        } finally {
            setBusy( false );
        }
    }

    return { apply, busy, error };
}

/** Figma `Dialog / Roadmap / PhaseExpansion` (`2228:8370`). */
export function ExpansionDialog( { projectId, scope, reactivated = false, defaultOpen = false, triggerClassName, triggerLabel }: {
    projectId: string;
    scope?: ExpansionScope;
    reactivated?: boolean;
    defaultOpen?: boolean;
    triggerClassName?: string;
    triggerLabel?: string;
} ) {
    const [ open, setOpen ] = useState( defaultOpen );
    const [ count, setCount ] = useState( 1 );
    const trigger = useRef<HTMLButtonElement>( null );
    const { apply, busy, error } = useExpansion( projectId, scope );
    const title = scope ? "この先のフェーズを考えますか？" : "AIでフェーズを増やす";
    const buttonText = triggerLabel ?? ( scope ? "AIとフェーズを増やす" : "AIでフェーズを増やす" );

    return (
        <>
            { ( !defaultOpen || !scope || scope.source === "review" ) && (
                <Button ref={trigger} size="sm" variant="secondary" className={triggerClassName} onClick={() => setOpen( true )}>
                    <Sparkles className="size-3.5"/>
                    {buttonText}
                </Button>
            ) }
            <Dialog open={open} onOpenChange={async next => {
                if( busy ) return;
                if( !next && scope?.source === "activation" && !( await apply( "dismiss", count ) ) ) return;
                setOpen( next );
            }}>
                <DialogContent className="sm:max-w-[31.25rem]" showCloseButton={!busy} finalFocus={() => trigger.current ?? undefined}>
                    <DialogHeader className="gap-2 pr-8">
                        <DialogTitle>{title}</DialogTitle>
                        <DialogDescription className="text-xs leading-relaxed text-white/85">
                            { reactivated ? "作業を再開するには、次のフェーズを決めましょう" : "これまでの進捗をふまえて、次に取り組むフェーズを追加できます" }
                        </DialogDescription>
                    </DialogHeader>
                    <PhaseCountPicker count={count} onChange={setCount} name={scope ? `expansion-${scope.source}` : "expansion-manual"} label="追加する件数："/>
                    { error && <p role="alert" className="text-xs text-destructive">{error}</p> }
                    <DialogFooter className="pt-1">
                        <Button size="modal" variant="secondary" disabled={busy} onClick={async () => {
                            if( !scope || await apply( "dismiss", count ) ) setOpen( false );
                        }}>あとで</Button>
                        <Button size="modal" disabled={busy} onClick={async () => {
                            if( await apply( "open", count ) ) setOpen( false );
                        }}>{ busy ? "読み込み中…" : "AIと話す" }</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

export function ActivationExpansionInvitation( { projectId, state }: { projectId: string; state: PhaseExpansionState } ) {
    const { offer, boundary_phase_id: boundaryId } = state;
    if( !offer || offer.opened || !boundaryId ) return null;
    return <ExpansionDialog key={`${boundaryId}:${offer.phase_id}`} projectId={projectId} scope={{ phaseId: offer.phase_id, boundaryId, source: "activation" }} defaultOpen/>;
}

export function ReviewExpansionInvitation( { projectId, scope }: { projectId: string; scope: ExpansionScope } ) {
    return (
        <section className="grid justify-items-start gap-2 rounded-[10px] border border-line bg-panel p-4">
            <h2 className="text-sm font-semibold text-white">この先のフェーズを考えますか？</h2>
            <p className="text-xs text-white/75">次の予定はまだありません。振り返りをもとに、次のフェーズをAIと考えられます</p>
            <ExpansionDialog projectId={projectId} scope={scope}/>
        </section>
    );
}

export function RoadmapExpansionActions( { projectId, eligible, reactivated, canModify, state, className }: {
    projectId: string;
    eligible: boolean;
    reactivated: boolean;
    canModify: boolean;
    activePhaseId?: string;
    state: PhaseExpansionState;
    className?: string;
} ) {
    const ask = usePhaseAssistant();
    const router = useRouter();
    return (
        <div className={className ?? "flex flex-wrap items-center justify-end gap-2"}>
            { eligible ? (
                <ExpansionDialog projectId={projectId} reactivated={reactivated} triggerClassName="h-8 rounded-none bg-dark px-3 text-xs font-medium text-white hover:bg-deep"/>
            ) : (
                <Button size="sm" variant="secondary" disabled title="フェーズを追加するには、先に1つ以上のフェーズを完了してください" className="h-8 rounded-none bg-dark px-3 text-xs font-medium text-white hover:bg-deep disabled:text-white/75 disabled:opacity-70">
                    <Sparkles className="size-3.5"/>
                    AIでフェーズを増やす
                </Button>
            ) }
            { canModify && (
                <Button size="sm" variant="secondary" className="h-8 rounded-none bg-dark px-3 text-xs font-medium text-white hover:bg-deep" onClick={() => {
                    ask( {
                        projectId,
                        context: { page: "roadmap_counselling" },
                        text: "予定フェーズをAIと見直したいです。ロードマップを確認し、どの予定フェーズを変更したいか質問してから、propose_phases の modify で提案してください。",
                    }, { drawer: false } );
                    router.push( `/project/${projectId}/roadmap-counselling?mode=edit` );
                }}>
                    AIとロードマップを見直す
                </Button>
            ) }
            { state.offer?.opened && state.boundary_phase_id && state.grant?.source === "activation" && (
                <ExpansionDialog
                    projectId={projectId}
                    scope={{ phaseId: state.offer.phase_id, boundaryId: state.boundary_phase_id, source: "activation" }}
                    triggerClassName="h-8 rounded-none bg-dark px-3 text-xs font-medium text-white hover:bg-deep"
                />
            ) }
        </div>
    );
}
