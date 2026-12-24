"use client"

import PreviewClient from "./preview-client";
import { ReactFlowProvider } from "@xyflow/react";
import { useSetAtom } from "jotai";
import { assistantDrawerOpenAtom } from "@/components/assistant/assistant-drawer";
import { buildPreviewGraph, type ApplyResult, type Graph } from "@/lib/tree/tree-changes";
import { getLayoutedElements } from "@/app/project/[projectId]/(ready)/tree/clientActions";
import { ChangeList, DiffCountBadges, KindBadge } from "./change-format";
import TrapeziumPanel from "@/components/layout/trapezium-panel";
import { PANEL_BUTTON_DANGER, PANEL_BUTTON_TEAL, TaskPanelShell } from "../task-panel-parts";

type Props = {

    onConfirm: () => void;
    onDecline: () => void;
    isOpen: boolean;

    goal?: string;
    warnings?: string[];
    /** Current canvas graph and the result of applying the proposal to it. */
    getPreview: () => { current: Graph, result: ApplyResult } | null;

}

/**
 * The AI's tree proposal as its own full-screen view, laid out like `Tree / Edit`: the preview graph on the canvas (hover a node for its
 * data) and, on the trapezium, the list of suggested edits with a fixed 適用 / 破棄 pair. Nothing is applied before 適用, and the
 * applied tree still has to be saved.
 */
const RequestedUpdateConfirmationPanel = ( { isOpen, onConfirm, onDecline, getPreview, goal, warnings = [] }: Props ) => {

    const setAssistantDrawerOpen = useSetAtom(assistantDrawerOpenAtom);

    if( !isOpen ) return null;

    const preview = getPreview();
    const result = preview?.result;
    const hasErrors = !!result && result.errors.length > 0;

    let previewGraph: Graph | null = null;
    if( preview ) {
        const { nodes, edges } = buildPreviewGraph( preview.current, preview.result );
        previewGraph = getLayoutedElements( nodes, edges );
    }

    const allWarnings = [ ...warnings, ...( result?.warnings ?? [] ) ];

    return (
        <div role="dialog" aria-modal="true" aria-label="AIの変更案のプレビュー" className="fixed inset-0 z-30 overflow-hidden bg-plum text-white">

            {/* the preview graph fills the full background behind the trapezium */}
            <div className="absolute inset-0">
                { previewGraph && (
                    <ReactFlowProvider>
                        <PreviewClient initialNodes={previewGraph.nodes} initialEdges={previewGraph.edges}/>
                    </ReactFlowProvider>
                ) }
            </div>

            <h1 className="pointer-events-none absolute top-[5.2%] left-[34%] z-10 -translate-x-1/2 text-center text-[clamp(1.1rem,1.25vw,1.5rem)] font-medium whitespace-nowrap">
                AIの変更案を確認しよう！
            </h1>

            <TrapeziumPanel shape="narrow" contentClassName="min-h-0">

                <TaskPanelShell
                    title="AIの提案"
                    footer={
                        <>
                            <button type="button" className={PANEL_BUTTON_DANGER} onClick={onDecline}> 破棄 </button>
                            <button type="button" className={PANEL_BUTTON_TEAL} disabled={hasErrors} onClick={() => { onConfirm(); setAssistantDrawerOpen(false) }}> 適用 </button>
                        </>
                    }
                >

                    <div className="flex flex-col items-end gap-3 text-sm">

                        { goal && <p className="text-base font-medium wrap-anywhere">{goal}</p> }

                        <p className="text-xs text-white/65">
                            内容を確認して、適用するか破棄してください。適用後もツリーを保存するまで反映されません。
                        </p>

                        <div className="flex flex-wrap justify-end gap-1.5">
                            <KindBadge kind="added"/> <KindBadge kind="updated"/> <KindBadge kind="moved"/> <KindBadge kind="deleted"/>
                        </div>
                        <p className="text-[11px] text-white/65">
                            ノードにカーソルを合わせると変更前後の内容を確認できます。緑の線は新しい接続、赤い点線は解除される接続です。
                        </p>

                        { result && <div className="flex items-center gap-2"><span className="text-xs font-medium">変更</span><DiffCountBadges diff={result.diff}/></div> }
                        { result && <div className="w-full text-left"><ChangeList diff={result.diff}/></div> }

                        { allWarnings.length > 0 && (
                            <ul className="w-full list-disc rounded-md bg-highlight/15 py-2 pr-2 pl-6 text-left text-xs text-highlight">
                                { allWarnings.map( w => <li key={w}>{w}</li> ) }
                            </ul>
                        ) }

                        { hasErrors && (
                            <div className="w-full rounded-md bg-destructive/15 p-2 text-left text-xs text-destructive">
                                <p className="mb-1 font-medium"> 現在のツリーにはこの変更案を適用できません： </p>
                                <ul className="list-disc pl-5"> { result!.errors.map( e => <li key={e}>{e}</li> ) } </ul>
                                <button type="button" className="mt-2 cursor-pointer rounded bg-selected px-3 py-1.5 text-white outline-none hover:bg-selected/70 focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => { onDecline(); setAssistantDrawerOpen(true) }}>
                                    破棄してAIに修正を依頼
                                </button>
                            </div>
                        ) }

                    </div>

                </TaskPanelShell>

            </TrapeziumPanel>

        </div>
    )
}

export default RequestedUpdateConfirmationPanel
