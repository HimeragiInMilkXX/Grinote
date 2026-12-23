"use client";

import { useState } from "react";
import { retryPhaseSummary } from "@/app/project/[projectId]/(ready)/roadmap/review/serverActions";
import { Button } from "@/components/ui/button";
import { phaseReviewLabel, phaseSummarySchema, readPhaseReflection, reviewReflectionFields } from "@/lib/phases/review";
import type { ProjectPhase } from "@/lib/phases/types";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

const labels = {
    recorded_facts: "記録から確認できること",
    user_reported: "本人の振り返り",
    ai_interpretation: "AIの見立て",
    recommendations: "次に試せること",
} as const;

export function PhaseSummary( { projectId, phase }: { projectId: string; phase: ProjectPhase } ) {

    const [ busy, setBusy ] = useState( false );
    const [ error, setError ] = useState( "" );
    if( phase.status !== "completed" ) return null;
    const summary = phaseSummarySchema.safeParse( phase.summary );
    const reflection = readPhaseReflection( phase.reflection );
    const unfinished = phase.summary_status === "pending" || phase.summary_status === "failed";

    return (
        <section className="grid gap-3 rounded-[8px] border border-line bg-selected/85 p-4 text-xs text-white/90">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">フェーズの振り返り</h3>
                { phase.close_outcome && <span className="rounded-full bg-dark px-2.5 py-0.5 text-[11px] text-white/80">{phaseReviewLabel[ phase.close_outcome ]}</span> }
            </div>
            { reviewReflectionFields.filter( field => reflection[ field.key ] ).map( field => (
                <div key={field.key} className="grid gap-0.5">
                    <p className="font-semibold text-white/75">{field.label}</p>
                    <p className="whitespace-pre-wrap leading-relaxed wrap-anywhere">{stripTrailingPeriods( reflection[ field.key ] )}</p>
                </div>
            ) ) }
            { summary.success && Object.entries( labels ).map( ( [ key, label ] ) => {
                const items = summary.data[ key as keyof typeof labels ];
                return items.length > 0 && (
                    <div key={key} className="grid gap-1">
                        <h4 className="font-semibold text-teal">{label}</h4>
                        <ul className="list-disc space-y-0.5 pl-4 text-white/85">
                            { items.map( ( item, index ) => <li key={index} className="wrap-anywhere">{stripTrailingPeriods( item )}</li> ) }
                        </ul>
                    </div>
                );
            } ) }
            { unfinished && (
                <div className="grid justify-items-start gap-2 pt-1">
                    <p role="status" className="text-white/70">{phase.summary_status === "pending" ? "まとめの作成を待っています" : "まとめを作成できませんでした"}</p>
                    <Button
                        size="modal"
                        variant="secondary"
                        disabled={busy}
                        onClick={async () => {
                            setBusy( true );
                            setError( "" );
                            try {
                                const result = await retryPhaseSummary( { projectId, phaseId: phase.id } );
                                if( !result.ok ) setError( result.message );
                            } catch {
                                setError( "通信エラーが発生しました。もう一度お試しください。" );
                            } finally {
                                setBusy( false );
                            }
                        }}
                    >
                        {busy ? "作成中…" : phase.summary_status === "pending" ? "まとめを作成" : "まとめを再作成"}
                    </Button>
                    { error && <p role="alert" className="text-xs text-destructive">{error}</p> }
                </div>
            ) }
        </section>
    );

}
