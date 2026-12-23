"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createInitialRoadmap } from "@/app/project/[projectId]/(ready)/roadmap/serverActions";
import { buildDiscussionPrompt } from "@/lib/phases/relevance/discussion";
import { PASS } from "@/lib/phases/relevance/config";
import { initialPhaseDraftsSchema, phaseHref } from "@/lib/phases/roadmap";
import type { PhaseDraft } from "@/lib/phases/types";
import { EMPTY_PHASE_DRAFT, PhaseFields } from "./phase-fields";
import { PhaseCountPicker } from "./phase-count-picker";
import { usePhaseAssistant } from "./phase-assistant";
import { ScoreCard } from "./score-card";
import { useDraftScoring } from "./use-draft-scoring";

/**
 * Manual roadmap setup (1–3 phases) in the Figma `Dialog / Roadmap / ManualSetup` (`2228:8355`) shell.
 * Keeps all live fields, count picker, ScoreCard, discuss link, and daily remaining counter.
 */
export function ManualRoadmapSetup( { projectId, version }: { projectId: string; version: number } ) {

    const router = useRouter();
    const ask = usePhaseAssistant();
    const scoring = useDraftScoring( projectId );
    const request = useRef<{ key: string; id: string } | null>( null );
    const [ open, setOpen ] = useState( false );
    const [ count, setCount ] = useState( 1 );
    const [ phases, setPhases ] = useState<PhaseDraft[]>( Array.from( { length: 3 }, () => ( { ...EMPTY_PHASE_DRAFT } ) ) );
    const [ busy, setBusy ] = useState( false );
    const [ error, setError ] = useState( "" );

    const parsed = initialPhaseDraftsSchema.safeParse( phases.slice( 0, count ) );
    const entries = parsed.success ? parsed.data.map( ( draft, index ) => ( { op: `initial:${index}`, draft } ) ) : [];
    const scored = parsed.success ? scoring.current( entries ) : null;
    const allPass = Boolean( scored?.items.every( item => item.passed && item.token ) );

    async function save() {
        if( !parsed.success || !scored || !allPass ) return;
        const key = JSON.stringify( { version, entries } );
        if( request.current?.key !== key ) request.current = { key, id: crypto.randomUUID() };
        setBusy( true );
        setError( "" );
        try {
            const result = await createInitialRoadmap( { projectId, version, requestId: request.current.id, phases: parsed.data, approvals: scored.items.map( item => item.token ) } );
            if( !result.ok ) { setError( result.message ); return; }
            router.replace( phaseHref( projectId, "roadmap" ) );
        } catch {
            setError( "通信エラーが発生しました。もう一度お試しください。" );
        } finally {
            setBusy( false );
        }
    }

    function discuss() {
        if( !scored || !parsed.success ) return;
        ask( {
            projectId,
            context: { page: "roadmap_counselling", phase_count: count },
            text: buildDiscussionPrompt( "setup", scored.items.map( ( item, index ) => ( { draft: parsed.data[ index ], score: item.score, advice: item.advice, issues: item.issues } ) ) ),
        }, { drawer: false } );
        setOpen( false );
    }

    return (
        <>
            <Button variant="secondary" onClick={() => setOpen( true )}>手動で作成</Button>
            <Dialog open={open} onOpenChange={next => { if( !busy && !scoring.busy ) setOpen( next ); }}>
                <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[35rem]" showCloseButton={!busy && !scoring.busy}>
                    <DialogHeader className="gap-2 pr-8">
                        <DialogTitle>手動でロードマップを作る</DialogTitle>
                        <DialogDescription className="text-xs leading-relaxed text-white/85">
                            1〜3つのフェーズを書いてAIに確認してもらいます
                            <br/>
                            {PASS}点以上で作成できます
                        </DialogDescription>
                    </DialogHeader>
                    <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void save(); }}>
                        <PhaseCountPicker count={count} onChange={setCount} name="initial-phase-count" label="作成する件数："/>
                        { phases.slice( 0, count ).map( ( phase, index ) => (
                            <section key={index} className="grid gap-2 rounded-[8px] bg-panel px-3 py-2.5">
                                <h3 className="text-xs font-semibold text-teal">フェーズ {index + 1}</h3>
                                <PhaseFields value={phase} disabled={busy || scoring.busy} onChange={next => setPhases( items => items.map( ( item, i ) => i === index ? next : item ) )}/>
                                { scored && scored.items[ index ] && <ScoreCard score={scored.items[ index ]}/> }
                            </section>
                        ) ) }
                        { ( error || scoring.error ) && <p role="alert" className="text-xs text-destructive">{error || scoring.error}</p> }
                        { scoring.remaining !== null && <p className="text-[11px] text-white/55">今日のAI確認の残り：{scoring.remaining}回</p> }
                        <DialogFooter className="pt-1">
                            { scored && <Button type="button" size="modal" variant="secondary" disabled={scoring.remaining === 0} onClick={() => scoring.reset()}>内容を直す</Button> }
                            { scored && !allPass && <Button type="button" size="modal" onClick={discuss}>相談ページで改善する</Button> }
                            { !scored && <Button type="button" size="modal" disabled={!parsed.success || scoring.busy || scoring.remaining === 0} onClick={() => void scoring.score( entries )}>{scoring.busy ? "確認中…" : "AIで確認する"}</Button> }
                            { scored && allPass && <Button type="submit" size="modal" disabled={busy}>{busy ? "作成中…" : "この内容で最初のフェーズを始める"}</Button> }
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );

}
