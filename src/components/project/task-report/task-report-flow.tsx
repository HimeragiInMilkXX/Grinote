"use client"

import { analyzeReport, confirmReport, deleteEvidence, resumeWork, saveReflectionDraft, submitEmptyReport, uploadEvidence, type EvidenceActionResult, type ReportActionResult, type ReportState } from "@/app/project/[projectId]/(ready)/task_report/serverActions";
import { confirmDialog } from "@/components/miscellaneous/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MAX_EVIDENCE, validateEvidenceFile, type EvidenceView } from "@/lib/journey/evidence";
import { evidenceAddedAfterAnalysis, modelRoundsOf, type JournalView } from "@/lib/journey/journal";
import { COUNTER_TOPIC } from "@/lib/mini-tools/counter-question";
import { EMPTY_REFLECTION, isReflectionComplete, isReportEmpty, reportSchema, type Reflection, type ReflectionKey } from "@/lib/journey/reflection";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { formatMinutes } from "@/components/project/journey/format";
import SpontaneousRejectedScreen, { type RejectedViewData } from "@/components/project/spontaneous/spontaneous-rejected-screen";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import ReportScene, { type ReportPillItem, type ReportStage } from "./report-scene";
import { AnalyzingView, BusyView, ClarifyView, FailedView, ResultStep } from "./report-outcome";
import { EvaluationStep, EvidenceStep } from "./report-steps";

/** Asks before leaving while there is something unsaved or an analysis is running. */
function useLeaveGuard( active: boolean ) {

    useEffect( () => {

        if( !active ) return;

        const onBeforeUnload = ( e: BeforeUnloadEvent ) => { e.preventDefault(); };
        window.addEventListener( "beforeunload", onBeforeUnload );

        return () => window.removeEventListener( "beforeunload", onBeforeUnload );

    }, [ active ] );

}

type Step = "evaluation" | "evidence";

/**
 * The task report (Figma `Page / Task Report / …`): 振り返り → 証拠 → AI分析 (→ 質問) → 結果. The two writing steps are
 * one form: nothing is sent to the AI until the second step is submitted (or skipped).
 */
const TaskReportFlow = ( { report, rejectedView }: { report: ReportState; rejectedView?: RejectedViewData } ) => {

    const { recordId, projectId, task, limits, evidenceEnabled, spontaneous, counter } = report;
    const { timer } = report;
    const router = useRouter();
    // 単発タスク the AI found unrelated to the goal (the record is already closed)
    const [ rejectedReason, setRejectedReason ] = useState<string | null>( null );

    const [ journal, setJournal ] = useState<JournalView | null>( report.journal );
    const [ evidence, setEvidence ] = useState<EvidenceView[]>( report.evidence );
    const [ uploading, setUploading ] = useState<string[]>( [] );
    const [ deletingId, setDeletingId ] = useState<string | null>( null );
    const [ error, setError ] = useState<string | null>( null );
    // answers belong to one clarification round (key), so a new round always starts empty
    const [ answerState, setAnswerState ] = useState<{ key: string; values: string[] }>( { key: "", values: [] } );
    const [ question, setQuestion ] = useState( 0 );
    const [ isPending, startTransition ] = useTransition();

    const status = journal?.status ?? "draft";
    const pendingQuestions = journal?.pendingQuestions ?? [];
    // the app's own question about the mini-tool counter (MVP 8.9) is not one of the AI's questions
    const counterAsked = ( journal?.clarifications ?? [] ).some( c => c.topic === COUNTER_TOPIC && !c.skipped && c.answer === "" && c.round === journal?.clarificationRounds );
    const hasAnalysis = !!journal?.analysis && status === "analyzed";
    const runsUsed = journal?.analysisRuns ?? 0;
    const runsLeft = Math.max( 0, limits.maxRuns - runsUsed );
    const hasEvidence = evidence.length > 0;
    const evidenceBusy = uploading.length > 0 || deletingId !== null;
    const busy = isPending || evidenceBusy;

    // the step being written; null = the screen follows the journal's status (result, questions, failure)
    const [ step, setStep ] = useState<Step | null>( status === "draft" || status === "skipped" ? "evaluation" : null );
    const editing = step !== null && hasAnalysis;

    const clarifyKey = `${journal?.clarificationRounds ?? 0}:${pendingQuestions.join( "|" )}`;
    const answers = answerState.key === clarifyKey ? answerState.values : pendingQuestions.map( () => "" );
    const setAnswer = ( i: number, value: string ) => setAnswerState( { key: clarifyKey, values: answers.map( ( a, j ) => j === i ? value : a ) } );

    // every answer is optional (only the length limit is checked)
    const resolver: Resolver<Reflection> = ( values, context, options ) => zodResolver( reportSchema() )( values, context, options ) as ReturnType<Resolver<Reflection>>;

    const form = useForm<Reflection>( {
        resolver,
        defaultValues: journal?.reflection ?? EMPTY_REFLECTION,
        mode: "onSubmit",
    } );

    const { register, handleSubmit, formState, getValues, reset, setError: setFieldError, clearErrors, control, trigger } = form;
    const values = useWatch( { control } ) as Partial<Reflection>;

    // files the current analysis didn't look at (uploaded while editing): confirm is blocked
    const unanalysed = hasAnalysis ? evidenceAddedAfterAnalysis( evidence, journal?.analysis ?? null ) : [];

    useLeaveGuard( busy || ( step !== null && formState.isDirty ) || answers.some( a => a.trim() ) );

    const lastSaved = useRef<string>( JSON.stringify( journal?.reflection ?? EMPTY_REFLECTION ) );

    // drafts are saved on blur while writing the first report (an analysed one changes only via 再分析)
    const saveDraft = () => {

        if( ( status !== "draft" && status !== "failed" ) || isPending ) return;

        const current = getValues();
        const key = JSON.stringify( current );
        if( key === lastSaved.current ) return;

        lastSaved.current = key;

        saveReflectionDraft( recordId, projectId, current )
            .then( res => {
                if( res.ok ) {
                    setJournal( res.journal );
                    reset( current, { keepValues: true } );
                }
            } )
            .catch( () => { lastSaved.current = ""; } );

    };

    const applyResult = ( res: ReportActionResult, onOk?: () => void ) => {

        if( res.journal ) setJournal( res.journal );

        if( res.ok ) {
            setError( null );
            onOk?.();
            return;
        }

        if( res.rejected ) {
            setError( null );
            setRejectedReason( res.rejected.reason );
            return;
        }

        setError( res.message );

        // a failed analysis has its own screen (retry / claim without AI)
        if( res.journal?.status === "failed" ) setStep( null );

        if( res.errors ) {
            for( const [ key, message ] of Object.entries( res.errors ) ) setFieldError( key as ReflectionKey, { message } );
            setStep( "evaluation" );
        }

    };

    const applyEvidenceResult = ( res: EvidenceActionResult ) => {

        if( res.journal ) setJournal( res.journal );
        if( res.ok ) setEvidence( res.evidence );
        return res.ok ? null : res.message;

    };

    /** Uploads one at a time (server actions run in order anyway); every problem is listed. */
    const addFiles = async ( files: File[] ) => {

        const errors: string[] = [];
        const slots = MAX_EVIDENCE - evidence.length;
        const accepted: File[] = [];

        for( const file of files ) {
            const check = validateEvidenceFile( file );
            if( !check.ok ) errors.push( check.error );
            else if( accepted.length >= slots ) errors.push( `「${file.name}」は追加できません（証拠は${MAX_EVIDENCE}件まで）。` );
            else accepted.push( file );
        }

        setError( errors.length ? errors.join( "\n" ) : null );
        if( accepted.length === 0 ) return;

        setUploading( accepted.map( f => f.name ) );

        for( const file of accepted ) {

            const data = new FormData();
            data.append( "file", file );

            try {
                const message = applyEvidenceResult( await uploadEvidence( recordId, projectId, data ) );
                if( message ) errors.push( `「${file.name}」: ${message}` );
            } catch {
                errors.push( `「${file.name}」: 通信エラーが発生しました。ファイルが大きすぎるか、接続が切れた可能性があります。` );
            }

            setUploading( names => names.slice( 1 ) );

        }

        setUploading( [] );
        setError( errors.length ? errors.join( "\n" ) : null );
        if( errors.length === 0 ) clearErrors();

    };

    const removeFile = async ( id: string ) => {

        const item = evidence.find( e => e.id === id );

        if( !await confirmDialog( {
            title: "証拠ファイルを削除しますか？",
            description: `「${item?.name ?? "このファイル"}」を削除します。${ hasAnalysis ? "AIの分析結果は残ります" : "" }`,
            confirmLabel: "削除する",
            cancelLabel: "キャンセル",
            destructive: true,
        } ) ) return;

        setDeletingId( id );

        try {
            setError( applyEvidenceResult( await deleteEvidence( recordId, projectId, id ) ) );
        } catch {
            setError( "通信エラーが発生しました。もう一度お試しください。" );
        } finally {
            setDeletingId( null );
        }

    };

    const run = ( input: { answers?: string[]; skip?: boolean } ) => {

        const reflection = getValues();

        startTransition( async () => {

            try {
                const res = await analyzeReport( recordId, projectId, { reflection, ...input } );
                applyResult( res, () => {
                    setStep( null );
                    lastSaved.current = JSON.stringify( reflection );
                    reset( reflection );
                } );
            } catch {
                setError( "通信エラーが発生しました。もう一度お試しください。" );
            }

        } );

    };

    const submitEmpty = async () => {

        if( !await confirmDialog( spontaneous
            ? {
                title: "何も書かずに提出しますか？",
                description: "AIは目標との関連だけを確認し、AIスコアは0になります（AI評価ボーナスなし・×1.00）。目標と関係ないと判断されると、経験値は受け取れません",
                confirmLabel: "何も書かずに提出",
                cancelLabel: "戻って記入する",
            }
            : {
                title: "何も書かずに提出しますか？",
                description: "振り返りと証拠が空のまま提出すると、AIの分析は行わず「レポート未記入（AIスコア0・ボーナスなし・×1.00）」としてジャーニーに記録されます。基本のXPとタスク完了記録はそのまま受け取れます",
                confirmLabel: "何も書かずに提出",
                cancelLabel: "戻って記入する",
            } ) ) return;

        startTransition( async () => {
            try {
                // redirects to the reward page on success
                const res = await submitEmptyReport( recordId, projectId, { reflection: getValues() } );
                if( res ) applyResult( res );
            } catch( e ) {
                if( isRedirect( e ) ) throw e;
                setError( "通信エラーが発生しました。もう一度お試しください。" );
            }
        } );

    };

    /** Sends the report: analysed (any answer or file), or the empty submission. */
    const submitReport = handleSubmit(
        reflection => {
            if( !isReportEmpty( reflection, evidence.length ) ) return run( {} );
            // an analysed report can't become empty: it is confirmed with its score instead
            if( hasAnalysis ) return setError( "振り返りか証拠がないと再分析できません。「結果に戻る」で今の分析を確定してください。" );
            void submitEmpty();
        },
        // a reflection over the length limit: back to the writing step
        () => setStep( "evaluation" ),
    );

    const confirm = () => {

        startTransition( async () => {
            try {
                // redirects to the reward page on success
                const res = await confirmReport( recordId, projectId );
                if( res ) applyResult( res );
            } catch( e ) {
                if( isRedirect( e ) ) throw e;
                setError( "通信エラーが発生しました。もう一度お試しください。" );
            }
        } );

    };

    const backToWork = async () => {

        if( !await confirmDialog( {
            title: "タイマーに戻りますか？",
            description: "記録した時間・書いた振り返り・アップロードした証拠は残りますが、AIの分析結果はやり直しになります",
            confirmLabel: "タイマーに戻る",
            cancelLabel: "キャンセル",
        } ) ) return;

        startTransition( async () => {
            try {
                const res = await resumeWork( recordId, projectId );
                if( res ) applyResult( res );
            } catch( e ) {
                if( isRedirect( e ) ) throw e;
                setError( "通信エラーが発生しました。もう一度お試しください。" );
            }
        } );

    };

    // ---- what is on screen ----

    const view: "analysing" | "evaluation" | "evidence" | "busy" | "clarify" | "result" | "failed" =
        isPending ? "analysing"
        : step !== null ? step
        : status === "analyzing" ? "busy"
        : status === "needs_clarification" && pendingQuestions.length > 0 ? "clarify"
        : hasAnalysis ? "result"
        : status === "failed" ? "failed"
        : "evaluation";

    const stage: ReportStage = view === "evaluation" ? "evaluation" : view === "evidence" ? "evidence" : view === "result" ? "result" : "outcome";

    const cancelEdit = () => { setStep( null ); reset( journal?.reflection ?? EMPTY_REFLECTION ); setError( null ); };
    const goTo = ( next: Step ) => { setError( null ); setStep( next ); };

    const toWork: ReportPillItem = { label: "タスクに戻る", onClick: () => void backToWork(), disabled: busy };
    const toEvaluation: ReportPillItem = { label: "振り返りへ", onClick: () => goTo( "evaluation" ), disabled: busy };
    const toEvidence: ReportPillItem = { label: "証拠へ", onClick: () => goTo( "evidence" ), disabled: busy };
    const toResult: ReportPillItem = { label: "結果に戻る", onClick: cancelEdit, disabled: busy };

    const pills: ReportPillItem[] =
        view === "evaluation" ? [ ...( editing ? [ toResult ] : [] ), toWork ]
        : view === "evidence" ? [ ...( editing ? [ toResult ] : [] ), toEvaluation, toWork ]
        : view === "result" || view === "failed" ? [ toEvidence, toEvaluation, toWork ]
        : view === "analysing" ? [ { ...toWork, disabled: true } ]
        : [ toWork ];

    const columnClassName =
        view === "evaluation" ? "w-[min(94vw,36rem)]"
        : view === "evidence" ? "w-[min(94vw,45rem)]"
        : view === "result" ? "w-[min(94vw,64rem)]"
        : view === "clarify" || view === "failed" ? "w-[min(94vw,45rem)]"
        : "w-[min(94vw,45rem)]";

    // how complete the report is (both recommended, everything optional)
    const reflectionDone = isReflectionComplete( values );
    const completeness = Number( hasEvidence ) + Number( reflectionDone );

    const roundNow = modelRoundsOf( journal?.clarificationRounds ?? 0, journal?.clarifications ?? [] );

    // Full-screen `Spontaneous / Rejected` view (`2228:7509`, Q137) when data is provided.
    if( rejectedReason !== null && rejectedView ) {
        const workMinutes = Math.round( report.durationMs / 60000 );
        const deltaMinutes = task.estimatedMinutes > 0 ? workMinutes - Math.round( task.estimatedMinutes ) : null;
        return (
            <SpontaneousRejectedScreen
                projectId={projectId}
                taskName={task.name}
                reason={rejectedReason}
                workMinutes={workMinutes}
                deltaMinutes={deltaMinutes}
                data={rejectedView}
            />
        );
    }

    return (

        <ReportScene
            stage={stage}
            pills={pills}
            projectId={projectId}
            columnClassName={columnClassName}
            summary={(
                <p>
                    { spontaneous && <span className="mr-2 rounded-full bg-warning px-1.5 py-px font-bold text-black">単発</span> }
                    「{ task.name }」　集中 { formatMinutes( report.durationMs / 60000, "0秒" ) }
                    { timer && <>　{ timer.sessions }セッション　休憩 { timer.breaks }回・{ formatMinutes( timer.breakMs / 60000, "0分" ) }</> }
                    　予定 { formatMinutes( task.estimatedMinutes ) }
                    { ( view === "evaluation" || view === "evidence" ) && <span className="mt-0.5 block" title="証拠と振り返りの両方があると、AIがより正確に評価し、記録も充実します（すべて任意です）">レポートの充実度 {completeness} / 2　証拠 { hasEvidence ? "✓" : "—" }　振り返り { reflectionDone ? "✓" : "—" }</span> }
                </p>
            )}
        >

            { view === "evaluation" && (
                <EvaluationStep
                    register={register}
                    values={values}
                    errors={formState.errors}
                    index={question}
                    onIndex={setQuestion}
                    onBlur={saveDraft}
                    disabled={isPending}
                    editing={editing}
                    error={error}
                    onSkip={ () => goTo( "evidence" ) }
                    onSubmit={ async () => { if( await trigger() ) goTo( "evidence" ); } }
                />
            ) }

            { view === "evidence" && (
                <EvidenceStep
                    evidence={evidence}
                    uploading={uploading}
                    deletingId={deletingId}
                    busy={busy}
                    disabledReason={ !evidenceEnabled
                        ? "現在、証拠を分析できるAI（クラウドAI）が利用できないため、証拠のアップロードは使えません。振り返りで報告してください"
                        : runsLeft <= 0 ? "AIの分析回数の上限に達したため、証拠を追加できません" : null }
                    error={error}
                    onFiles={ files => { void addFiles( files ); } }
                    onDelete={ id => { void removeFile( id ); } }
                    onSkip={ () => { void submitReport(); } }
                    onSubmit={ () => { void submitReport(); } }
                    submitting={isPending}
                />
            ) }

            { view === "analysing" && <AnalyzingView evidenceCount={evidence.length} counter={counter}/> }

            { view === "busy" && <BusyView evidenceCount={evidence.length}/> }

            { view === "clarify" && (
                <ClarifyView
                    questions={pendingQuestions}
                    answers={answers}
                    onAnswer={setAnswer}
                    counter={counterAsked}
                    round={roundNow}
                    maxRounds={limits.maxRounds}
                    reflection={values}
                    evidence={evidence}
                    busy={isPending}
                    error={error}
                    onSkip={ () => run( { skip: true } ) }
                    onSubmit={ () => run( { answers } ) }
                />
            ) }

            { view === "result" && journal?.analysis && (
                <ResultStep
                    analysis={journal.analysis}
                    evidence={evidence}
                    spontaneousRelevance={ spontaneous ? journal.goalRelevance : null }
                    unanalysedCount={unanalysed.length}
                    runsUsed={runsUsed}
                    runsMax={limits.maxRuns}
                    busy={busy}
                    deletingId={deletingId}
                    error={error}
                    onDeleteEvidence={ id => { void removeFile( id ); } }
                    onEdit={ () => goTo( "evaluation" ) }
                    onReanalyse={ () => { setError( null ); run( {} ); } }
                    onConfirm={confirm}
                />
            ) }

            { view === "failed" && (
                <FailedView
                    spontaneous={spontaneous}
                    busy={busy}
                    error={error}
                    onRetry={ () => { setError( null ); void submitReport(); } }
                    onClaimWithoutAi={confirm}
                />
            ) }

            {/* a 単発タスク the AI found unrelated to the goal: closed without a reward */}
            <Dialog open={rejectedReason !== null} onOpenChange={ open => { if( !open ) router.push( `/project/${projectId}/dashboard` ); } }>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2"><ShieldAlert className="size-5 text-warning"/> この単発タスクは記録されませんでした</DialogTitle>
                        <DialogDescription>
                            AIが、このタスクはプロジェクトの目標につながらないと判断しました。経験値とアイテムはなく、今日のタスク連続記録にも影響しません。
                        </DialogDescription>
                    </DialogHeader>
                    <p className="rounded-lg border border-warning/60 bg-warning/10 p-3 text-sm">{ stripTrailingPeriods( rejectedReason ) }</p>
                    <DialogFooter>
                        <Button size="modal" onClick={() => router.push( `/project/${projectId}/dashboard` )}>ダッシュボードへ</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </ReportScene>

    );

};

/** Next.js redirect() from a server action surfaces as a thrown error on the client in some cases. */
function isRedirect( e: unknown ) {

    return typeof e === "object" && e !== null && "digest" in e && String( ( e as { digest?: unknown } ).digest ).startsWith( "NEXT_REDIRECT" );

}

export default TaskReportFlow;
