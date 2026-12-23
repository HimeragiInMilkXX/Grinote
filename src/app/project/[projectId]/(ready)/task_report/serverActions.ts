"use server";

/**
 * Task report (journey system, docs/journey-system.md): after 完成 the record is 'reviewing'.
 * The user writes the three reflections, the AI analyses them (or asks for clarification), the
 * user confirms, and confirmReport awards the XP with the AI score.
 *
 * Journal status: draft → analyzing → needs_clarification | analyzed | failed → confirmed.
 * Everything in the report is optional (MVP 8.6): an empty report (no answers, no files) skips
 * the AI (`submitEmptyReport`: status 'skipped', ai_score 0, ×1.00) and is confirmed at once.
 * - At most MAX_ANALYSIS_RUNS analyses per record, whatever happens in between (作業に戻る too).
 * - Once analysed, the record always keeps a usable analysis: a failed or clarifying re-analysis
 *   and 作業に戻る keep the previous one, so the user can never get stuck.
 * - The analysis stores the reflections it was made from; confirming writes them back, so the
 *   journey always shows the text the score was computed from.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { asJourneyAnalysis } from "@/lib/journey/analysis";
import { RUN_BUDGET_MS, runJourneyAnalysis } from "@/lib/journey/analyze";
import { asEvidenceItems, cleanEvidenceName, evidencePath, isEvidencePathFor, MAX_EVIDENCE, validateEvidenceFile, type EvidenceItem, type EvidenceView } from "@/lib/journey/evidence";
import { EVIDENCE_BUCKET, removeEvidenceFiles, withSignedUrls } from "@/lib/journey/evidence-db";
import { getEvidenceModelId, isEvidenceAnalysisAvailable, prepareEvidenceParts } from "@/lib/journey/evidence-model";
import { loadJourneyEntries, toHistorySummary } from "@/lib/journey/history";
import {
    MAX_ANALYSIS_RUNS, MAX_CLARIFICATION_ROUNDS, evidenceAddedAfterAnalysis, modelRoundsOf, pendingQuestionsOf, asClarifications, recoveredStatus, settledClarifications, settlePendingClarifications,
    toJournalView, type JournalView, type TaskJournalRow,
} from "@/lib/journey/journal";
import { createJournalSnapshot, loadJournal, recoverStaleJournal, updateJournal } from "@/lib/journey/journal-db";
import { EMPTY_REFLECTION, isReportEmpty, toReflectionDraft, validateClarificationAnswers, validateReport, type Reflection, type ReflectionKey } from "@/lib/journey/reflection";
import { loadProjectPhase } from "@/lib/phases/data";
import { awardTaskCompletion } from "@/lib/rewards/award-task";
import { refreshPhaseReview } from "@/lib/phases/readiness";
import { markNextActionProgress } from "@/lib/next-action/data";
import { capOutline } from "@/lib/journey/prompt";
import { COUNTER_QUESTION, COUNTER_TOPIC, counterPurposeOf, needsCounterQuestion } from "@/lib/mini-tools/counter-question";
import { loadMiniToolsForRecords } from "@/lib/mini-tools/data";
import { hasMiniToolsUsage } from "@/lib/mini-tools/schema";
import { asGoalRelevance, canClarifyMore, type GoalRelevance } from "@/lib/spontaneous/relevance";
import { runSpontaneousRelevance } from "@/lib/spontaneous/run";
import { asSpontaneous } from "@/lib/spontaneous/schema";
import { intervalToMinutes, msToMinutes } from "@/lib/rewards/breakdown";
import { createActionClient } from "@/utils/supabase/actions";
import { createClient, requireUser } from "@/utils/supabase/server";
import { errorMessage } from "@/utils/utils";
import { applyTimerEvent, asTimerState } from "@/lib/timer/machine";
import { summarizeStoredTimer, summarizeTimer } from "@/lib/timer/summary";
import { toWorkPattern } from "@/lib/timer/pattern";
import type { TimerSummary } from "@/lib/timer/types";
import { TIMER_BREAK_OVERRUN_GRACE_MS } from "@/lib/timer/server-config";

const HISTORY_LIMIT = 5;

export interface ReportTask {
    name: string;
    description: string | null;
    estimatedMinutes: number;
    isLoop: boolean;
    repetitionsCompleted: number;
    repetitionsRequired: number;
}

export interface ReportState {
    recordId: number;
    projectId: string;
    /** null for a 単発タスク */
    nodeId: string | null;
    /** a 単発タスク: checked for goal relevance, no AI-less claim */
    spontaneous: boolean;
    durationMs: number;
    endedAt: string | null;
    /** sessions / breaks / timers used (null for records before 4.5) */
    timer: TimerSummary | null;
    task: ReportTask;
    journal: JournalView | null;
    /** uploaded files with signed URLs for display */
    evidence: EvidenceView[];
    /** false: no model can look at media right now (no Gemini key), so uploads are off */
    evidenceEnabled: boolean;
    limits: { maxRuns: number; maxRounds: number };
    /** the mini-tool counter of the task (0 = unused), for the "analysing" text */
    counter: number;
}

export type ReportActionResult =
    | { ok: true; journal: JournalView }
    | { ok: false; message: string; errors?: Partial<Record<ReflectionKey, string>>; journal?: JournalView; /** 単発タスク the AI found unrelated to the goal: the record is closed as abandoned */ rejected?: { reason: string } };

export type EvidenceActionResult =
    | { ok: true; journal: JournalView; evidence: EvidenceView[] }
    | { ok: false; message: string; journal?: JournalView };

type NodeRow = { task_name: string; description: string | null; time_limit: string | null; isLoop: boolean; repetitions_completed: number | null; repetitions_required: number | null };

type RecordRow = {
    id: number;
    phase_id: string;
    status: string;
    node_id: string | null;
    spontaneous: unknown;
    duration: number | string | null;
    ended_at: string | null;
    updated_at: string;
    timer: unknown;
    nodes: NodeRow | NodeRow[] | null;
};

const RECORD_SELECT = "id, phase_id, status, node_id, spontaneous, duration, ended_at, updated_at, timer, nodes ( task_name, description, time_limit, isLoop, repetitions_completed, repetitions_required )";

const MESSAGES = {
    notReviewing: "このタスクはレポート待ちではありません。",
    confirmed: "このレポートはすでに確定しています。",
    runLimit: `AIの分析は${MAX_ANALYSIS_RUNS}回までです。現在の分析で確定してください。`,
    conflict: "別の画面でレポートが更新されました。ページを再読み込みしてください。",
    analyzing: "AIが分析中です。終わるまでお待ちください。",
    notReady: "AIの分析が終わってから確定してください。",
    invalidReflection: "振り返りを確認してください。",
    emptyReport: "振り返りも証拠もないレポートはAIに分析できません。「何も書かずに提出」で提出してください（AIスコア0）。",
    notEmpty: "振り返りか証拠があるので、AIに分析してもらってください。",
    evidenceUnavailable: "現在、証拠を分析できるAI（クラウドAI）が利用できないため、アップロードできません。",
    evidenceLimit: `証拠は${MAX_EVIDENCE}件までです。`,
    evidenceNoRuns: "AIの分析回数の上限に達したため、証拠を追加できません。",
    evidenceClarifying: "AIの質問に答えてから証拠を追加してください。",
    evidenceUploadFailed: "ファイルのアップロードに失敗しました。もう一度お試しください。",
    evidenceNotAnalyzed: "分析のあとに追加した証拠があります。再分析するか、その証拠を削除してから確定してください。",
    spontaneousNeedsAi: "単発タスクはAIによる目標との関連の確認が必要です。もう一度分析してください。",
    unknown: "エラーが発生しました。もう一度お試しください。",
} as const;

/** redirect() throws a special error that must reach Next.js. */
const isNextRedirect = ( e: unknown ) => typeof e === "object" && e !== null && "digest" in e && String( ( e as { digest?: unknown } ).digest ).startsWith( "NEXT_REDIRECT" );

const nodeOf = ( record: RecordRow ) => Array.isArray( record.nodes ) ? record.nodes[0] ?? null : record.nodes;

function toTask( record: RecordRow, journal: TaskJournalRow | null ): ReportTask {

    const node = nodeOf( record );

    return {
        name: journal?.task_name || node?.task_name || asSpontaneous( record.spontaneous )?.task_name || "",
        description: journal?.task_description ?? node?.description ?? null,
        // the snapshot taken at 完成 is what the reward uses
        estimatedMinutes: journal?.estimated_minutes != null ? Number( journal.estimated_minutes ) : intervalToMinutes( node?.time_limit ),
        isLoop: !!node?.isLoop,
        repetitionsCompleted: node?.repetitions_completed ?? 0,
        repetitionsRequired: node?.repetitions_required ?? 1,
    };

}

async function loadRecord( supabase: SupabaseClient, recordId: number, projectId: string, userId: string ): Promise<RecordRow | null> {

    const { data, error } = await supabase
        .from( "records" )
        .select( RECORD_SELECT )
        .eq( "id", recordId ).eq( "project_id", projectId ).eq( "user_id", userId )
        .maybeSingle();

    if( error ) throw new Error( error.message );

    return data as unknown as RecordRow | null;

}

/** The journal of a reviewing record (created at 完成; created here for records finished before that). */
async function ensureJournal( supabase: SupabaseClient, record: RecordRow, projectId: string, userId: string ): Promise<TaskJournalRow> {

    const existing = await recoverStaleJournal( supabase, await loadJournal( supabase, record.id ) );
    if( existing ) return existing;

    const sp = record.node_id ? null : asSpontaneous( record.spontaneous );
    const node = sp ? { task_name: sp.task_name, description: sp.description, time_limit: sp.time_limit } : nodeOf( record );
    await createJournalSnapshot( supabase, { recordId: record.id, projectId, userId, phaseId: record.phase_id, nodeId: record.node_id, node } );

    const created = await loadJournal( supabase, record.id );
    if( !created ) throw new Error( "レポートの下書きを作成できませんでした。" );

    return created;

}

const reflectionColumns = ( r: Reflection ) => ( { reflection_learned: r.learned, reflection_difficult: r.difficult, reflection_next: r.next } );

const storedReflection = ( j: TaskJournalRow ) => toReflectionDraft( { learned: j.reflection_learned, difficult: j.reflection_difficult, next: j.reflection_next } );

const hasUsableAnalysis = ( j: TaskJournalRow ) => j.ai_score != null && asJourneyAnalysis( j.analysis ) != null;

/** 作業に戻る: the closed timer re-opens as a pause starting now (report time isn't counted). */
function reopenedTimer( record: RecordRow ) {
    const timer = asTimerState( record.timer );
    if( !timer || timer.phase !== "ended" ) return {};
    return { timer: applyTimerEvent( timer, { type: "reopen" }, Date.now(), { overrunGraceMs: TIMER_BREAK_OVERRUN_GRACE_MS } ) };
}

/** For the report page. Redirects when the record isn't waiting for its report. */
export const getReport = async ( recordId: number, projectId: string ): Promise<ReportState> => {

    const supabase = await createClient();
    const user = await requireUser( supabase );

    const record = await loadRecord( supabase, recordId, projectId, user.id );

    if( !record ) redirect( `/project/${projectId}/dashboard` );
    if( record.status === "completed" ) redirect( `/project/${projectId}/task_complete?recordId=${recordId}` );
    if( record.status === "active" || record.status === "paused" ) redirect( `/project/${projectId}/onair` );
    if( record.status !== "reviewing" ) redirect( `/project/${projectId}/dashboard` );

    const journal = await loadJournal( supabase, recordId );

    // an interrupted run shows as what it recovers to; the next action writes it
    const view = journal ? toJournalView( { ...journal, analysis_status: recoveredStatus( journal ) ?? journal.analysis_status } ) : null;

    const usage = ( await loadMiniToolsForRecords( supabase, [ recordId ] ) ).get( recordId );

    return {
        recordId,
        projectId,
        nodeId: record.node_id,
        spontaneous: record.node_id === null,
        durationMs: Number( record.duration ) || 0,
        endedAt: record.ended_at,
        timer: summarizeStoredTimer( record.timer ),
        task: toTask( record, journal ),
        journal: view,
        evidence: await withSignedUrls( supabase, asEvidenceItems( journal?.evidence ) ),
        evidenceEnabled: isEvidenceAnalysisAvailable(),
        limits: { maxRuns: MAX_ANALYSIS_RUNS, maxRounds: MAX_CLARIFICATION_ROUNDS },
        counter: usage?.counter ?? 0,
    };

};

/** Saves unvalidated reflections while the user writes the first report (draft / failed only). */
export const saveReflectionDraft = async ( recordId: number, projectId: string, draft: Partial<Reflection> ): Promise<ReportActionResult> => {

    try {

        const supabase = await createActionClient();
        const user = await requireUser( supabase );

        const record = await loadRecord( supabase, recordId, projectId, user.id );
        if( !record || record.status !== "reviewing" ) return { ok: false, message: MESSAGES.notReviewing };

        const journal = await ensureJournal( supabase, record, projectId, user.id );

        if( journal.confirmed_at ) return { ok: false, message: MESSAGES.confirmed };
        // analysed / clarifying / running reports change only through 分析 (the text goes with the run)
        if( journal.analysis_status !== "draft" && journal.analysis_status !== "failed" && journal.analysis_status !== "skipped" ) return { ok: true, journal: toJournalView( journal ) };

        // writing again after an empty submission whose award failed: back to a normal draft
        const reopen = journal.analysis_status === "skipped" ? { analysis_status: "draft" as const, ai_score: null, goal_relevance: null } : {};
        const updated = await updateJournal( supabase, journal, { ...reflectionColumns( toReflectionDraft( draft ) ), ...reopen } );
        if( !updated ) return { ok: false, message: MESSAGES.conflict };

        return { ok: true, journal: toJournalView( updated ) };

    } catch( e ) {

        console.error( "[journey] saveReflectionDraft", errorMessage( e ) );
        return { ok: false, message: MESSAGES.unknown };

    }

};

/** The goal-relevance verdict as stored on the journal. */
const toGoalRelevance = ( v: { relevant: boolean; reason: string }, model: string ): GoalRelevance => ( { relevant: v.relevant, reason: v.reason, model, at: new Date().toISOString(), phase: "report" } );

/**
 * A 単発タスク the AI found unrelated to the project's goal: the record is closed as 'abandoned'
 * (kept with `spontaneous.rejected`; no XP, no items, not shown in the journey, and it doesn't
 * break today's task streak), and the uploaded evidence files are removed.
 */
async function rejectSpontaneous( supabase: SupabaseClient, record: RecordRow, journal: TaskJournalRow, args: { projectId: string; userId: string; reason: string; model: string } ): Promise<ReportActionResult> {

    const { projectId, userId, reason, model } = args;
    const at = new Date().toISOString();
    const snapshot = asSpontaneous( record.spontaneous );

    const { data, error } = await supabase
        .from( "records" )
        .update( { status: "abandoned", spontaneous: { ...( snapshot ?? {} ), rejected: { reason, model, at } } } )
        .eq( "id", record.id ).eq( "project_id", projectId ).eq( "status", "reviewing" )
        .select( "id" );

    if( error ) throw new Error( error.message );
    if( !data?.length ) return { ok: false, message: MESSAGES.notReviewing };

    // best-effort cleanup: the record is already closed, so a failure here is only logged
    try {

        const paths = asEvidenceItems( journal.evidence ).filter( e => isEvidencePathFor( e.path, userId, projectId, record.id ) ).map( e => e.path );
        if( paths.length > 0 ) await removeEvidenceFiles( supabase, paths );

        await updateJournal( supabase, journal, { evidence: [], analysis_status: "draft", goal_relevance: { relevant: false, reason, model, at, phase: "report" } satisfies GoalRelevance } );

    } catch( e ) {

        console.error( "[spontaneous] reject cleanup", errorMessage( e ) );

    }

    return { ok: false, message: reason, rejected: { reason } };

}

/**
 * An empty report of a 単発タスク still gets the goal-relevance check (no review, no score). The journal
 * is already locked ('analyzing'). Relevant: the report is sent as an empty one (score 0) and confirmed;
 * unrelated: the task is rejected; the AI may first ask questions (the journal's clarifications).
 */
async function checkEmptySpontaneous( supabase: SupabaseClient, record: RecordRow, journal: TaskJournalRow, args: { projectId: string; userId: string; clarifications: ReturnType<typeof asClarifications>; skip: boolean } ): Promise<ReportActionResult> {

    const { projectId, userId, clarifications, skip } = args;

    let run: Awaited<ReturnType<typeof runSpontaneousRelevance>>;

    try {

        const [ projectRes, nodesRes, phase ] = await Promise.all( [
            supabase.from( "projects" ).select( "name, final_goal, description" ).eq( "id", projectId ).single(),
            supabase.from( "nodes" ).select( "task_name" ).eq( "project_id", projectId ).eq( "phase_id", record.phase_id ),
            loadProjectPhase( supabase, projectId, record.phase_id ),
        ] );

        if( projectRes.error ) throw new Error( projectRes.error.message );

        const snapshot = asSpontaneous( record.spontaneous );
        const estimated = journal.estimated_minutes != null ? Number( journal.estimated_minutes ) : NaN;
        const timer = asTimerState( record.timer );

        run = await runSpontaneousRelevance( {
            phase: "report",
            project: { name: projectRes.data.name, finalGoal: projectRes.data.final_goal, description: projectRes.data.description, phaseObjective: phase?.objective },
            outline: capOutline( ( nodesRes.data ?? [] ).map( n => String( n.task_name ?? "" ) ) ),
            task: { name: journal.task_name || snapshot?.task_name || "", description: journal.task_description ?? snapshot?.description, timeLimitMinutes: Number.isFinite( estimated ) && estimated > 0 ? estimated : null },
            clarifications: settledClarifications( clarifications ).map( c => ( { round: c.round, question: c.question, answer: c.skipped ? "" : c.answer } ) ),
            canClarify: !skip && canClarifyMore( modelRoundsOf( journal.clarification_rounds, clarifications ) ),
            session: { actualMinutes: msToMinutes( Number( record.duration ) || 0 ), work: timer ? toWorkPattern( summarizeTimer( timer ) ) : undefined },
        } );

    } catch( e ) {

        // unlock before giving up (there is no earlier analysis to fall back to)
        await updateJournal( supabase, journal, { analysis_status: "failed" } ).catch( () => null );
        throw e;

    }

    if( !run.ok ) {

        const updated = await updateJournal( supabase, journal, { analysis_status: "failed", model: run.model } );

        return { ok: false, message: run.message, journal: toJournalView( updated ?? journal ) };

    }

    if( run.result.kind === "clarify" ) {

        const round = journal.clarification_rounds + 1;

        const updated = await updateJournal( supabase, journal, {
            clarifications: [ ...clarifications, ...run.result.questions.map( question => ( { round, question, answer: "", skipped: false } ) ) ],
            clarification_rounds: round,
            analysis_status: "needs_clarification",
            model: run.model,
        } );

        if( !updated ) return { ok: false, message: MESSAGES.conflict };

        return { ok: true, journal: toJournalView( updated ) };

    }

    if( !run.result.relevant ) return rejectSpontaneous( supabase, record, journal, { projectId, userId, reason: run.result.reason, model: run.model } );

    const sent = await updateJournal( supabase, journal, {
        ...reflectionColumns( EMPTY_REFLECTION ),
        analysis_status: "skipped",
        ai_score: 0,
        verification: "self_report",
        model: run.model,
        goal_relevance: toGoalRelevance( run.result, run.model ),
    } );

    if( !sent ) return { ok: false, message: MESSAGES.conflict };

    // awards the XP and redirects to the reward page
    return confirmReport( record.id, projectId );

}

/**
 * Runs the AI analysis of the report. `answers` fill the pending clarifying questions;
 * `skip` (これ以上書けない) skips them and makes the AI judge now.
 */
export const analyzeReport = async ( recordId: number, projectId: string, input: { reflection: unknown; answers?: unknown; skip?: boolean } ): Promise<ReportActionResult> => {

    try {

        const supabase = await createActionClient();
        const user = await requireUser( supabase );

        const record = await loadRecord( supabase, recordId, projectId, user.id );
        if( !record || record.status !== "reviewing" ) return { ok: false, message: MESSAGES.notReviewing };

        let journal = await ensureJournal( supabase, record, projectId, user.id );
        if( journal.confirmed_at ) return { ok: false, message: MESSAGES.confirmed };
        if( journal.analysis_status === "analyzing" ) return { ok: false, message: MESSAGES.analyzing, journal: toJournalView( journal ) };

        // either the three answers or at least one evidence file
        const evidenceItems = asEvidenceItems( journal.evidence );
        const reflection = validateReport( input.reflection, { hasEvidence: evidenceItems.length > 0 } );
        if( !reflection.ok ) return { ok: false, message: MESSAGES.invalidReflection, errors: reflection.errors, journal: toJournalView( journal ) };
        const spontaneous = record.node_id === null;

        // an empty report has nothing to analyse; a 単発タスク still gets its goal-relevance check
        // (an already analysed report can't become empty)
        const emptySpontaneous = spontaneous && isReportEmpty( reflection.value, evidenceItems.length ) && !hasUsableAnalysis( journal );
        if( isReportEmpty( reflection.value, evidenceItems.length ) && !emptySpontaneous ) return { ok: false, message: MESSAGES.emptyReport, journal: toJournalView( journal ) };

        // the cap holds across re-analysis, clarification rounds and 作業に戻る
        if( !emptySpontaneous && journal.analysis_runs >= MAX_ANALYSIS_RUNS ) return { ok: false, message: MESSAGES.runLimit, journal: toJournalView( journal ) };

        const hadAnalysis = hasUsableAnalysis( journal );
        const statusAfterFailure = hadAnalysis ? "analyzed" : "failed";

        // settle the pending clarifying questions (answered or skipped)
        let clarifications = asClarifications( journal.clarifications );
        const pending = pendingQuestionsOf( journal.analysis_status, clarifications, journal.clarification_rounds );
        const skip = input.skip === true;

        if( pending.length > 0 ) {

            if( skip ) clarifications = settlePendingClarifications( clarifications, journal.clarification_rounds, null );
            else {
                const answers = validateClarificationAnswers( pending, input.answers );
                if( !answers.ok ) return { ok: false, message: answers.error, journal: toJournalView( journal ) };
                clarifications = settlePendingClarifications( clarifications, journal.clarification_rounds, answers.value );
            }

        }

        // MVP 8.9: a report with a counter above 0 first gets the app's own question about it (fixed
        // text, no model run, no analysis run spent, and not one of the model's clarification rounds)
        const miniTools = emptySpontaneous ? null : ( await loadMiniToolsForRecords( supabase, [ record.id ] ) ).get( record.id ) ?? null;

        if( miniTools && needsCounterQuestion( miniTools, clarifications, false, skip ) ) {

            const round = journal.clarification_rounds + 1;

            const asked = await updateJournal( supabase, journal, {
                ...reflectionColumns( reflection.value ),
                clarifications: [ ...clarifications, { round, question: COUNTER_QUESTION( miniTools.counter ), answer: "", skipped: false, topic: COUNTER_TOPIC } ],
                clarification_rounds: round,
                analysis_status: "needs_clarification",
            } );

            if( !asked ) return { ok: false, message: MESSAGES.conflict };

            return { ok: true, journal: toJournalView( asked ) };

        }

        // save what the user wrote and lock the report while the (slow) model runs; confirming
        // meanwhile is refused, and the previous analysis (if any) stays in place
        const saved = await updateJournal( supabase, journal, {
            ...reflectionColumns( reflection.value ),
            clarifications,
            analysis_status: "analyzing",
        } );
        if( !saved ) return { ok: false, message: MESSAGES.conflict };
        journal = saved;

        if( emptySpontaneous ) return await checkEmptySpontaneous( supabase, record, journal, { projectId, userId: user.id, clarifications, skip } );

        let run: Awaited<ReturnType<typeof runJourneyAnalysis>>;

        try {

            const [ projectRes, entries, nodeNames, phase ] = await Promise.all( [
                supabase.from( "projects" ).select( "name, final_goal, description" ).eq( "id", projectId ).single(),
        loadJourneyEntries( supabase, projectId, { phaseId: record.phase_id, limit: HISTORY_LIMIT } ),
                // a 単発タスク is judged against the goal tree too
                spontaneous ? supabase.from( "nodes" ).select( "task_name" ).eq( "project_id", projectId ).eq( "phase_id", record.phase_id ).then( r => ( r.data ?? [] ).map( n => String( n.task_name ?? "" ) ) ) : Promise.resolve( [] as string[] ),
                loadProjectPhase( supabase, projectId, record.phase_id ),
            ] );

            if( projectRes.error ) throw new Error( projectRes.error.message );

            const task = toTask( record, journal );

            // the files go to the multimodal model (uploads count towards the run's time budget)
            const signal = AbortSignal.timeout( RUN_BUDGET_MS );
            const evidenceModelId = evidenceItems.length > 0 ? getEvidenceModelId() : null;
            const prepared = evidenceModelId ? await prepareEvidenceParts( supabase, evidenceItems, signal ) : null;

            run = await runJourneyAnalysis( {
                project: { name: projectRes.data.name, finalGoal: projectRes.data.final_goal, description: projectRes.data.description, phaseObjective: phase?.objective },
                task: { name: task.name, description: task.description, estimatedMinutes: task.estimatedMinutes, isLoop: task.isLoop, repetitionsCompleted: task.repetitionsCompleted, repetitionsRequired: task.repetitionsRequired },
                actualMinutes: msToMinutes( Number( record.duration ) || 0 ),
                work: ( () => { const t = asTimerState( record.timer ); return t ? toWorkPattern( summarizeTimer( t ) ) : undefined; } )(),
                reflection: reflection.value,
                clarifications: settledClarifications( clarifications ),
                history: entries.map( toHistorySummary ).filter( ( h ): h is NonNullable<typeof h> => !!h ),
                canClarify: !skip && modelRoundsOf( journal.clarification_rounds, clarifications ) < MAX_CLARIFICATION_ROUNDS,
                evidence: evidenceItems.map( e => ( { id: e.id, kind: e.kind, name: e.name, sent: false } ) ),
                ...( spontaneous ? { spontaneous: { outline: capOutline( nodeNames ) } } : {} ),
                ...( hasMiniToolsUsage( miniTools ) ? { miniTools: { ...miniTools, counterPurpose: counterPurposeOf( clarifications ) } } : {} ),
            }, prepared && evidenceModelId ? { modelId: evidenceModelId, parts: prepared.map( p => p.part ) } : undefined, signal );

        } catch( e ) {

            // unlock before giving up
            await updateJournal( supabase, journal, { analysis_status: statusAfterFailure } ).catch( () => null );
            throw e;

        }

        let updated: TaskJournalRow | null;

        if( !run.ok ) {

            // a failed re-analysis keeps the previous analysis; otherwise the no-AI claim opens up
            updated = await updateJournal( supabase, journal, { analysis_status: statusAfterFailure, model: run.model } );

            return { ok: false, message: run.message, journal: toJournalView( updated ?? journal ) };

        }

        if( run.result.kind === "clarify" ) {

            const round = journal.clarification_rounds + 1;

            updated = await updateJournal( supabase, journal, {
                clarifications: [ ...clarifications, ...run.result.questions.map( question => ( { round, question, answer: "", skipped: false } ) ) ],
                clarification_rounds: round,
                analysis_status: "needs_clarification",
                model: run.model,
            } );

        } else {

            const analysis = { ...run.result.analysis, reflection: reflection.value };

            let goalRelevance: GoalRelevance | undefined;

            if( spontaneous ) {

                const verdict = run.result.goalRelevance;

                if( !verdict ) {
                    // can't happen (a 単発 run always returns a verdict); never reward without one
                    await updateJournal( supabase, journal, { analysis_status: statusAfterFailure } ).catch( () => null );
                    return { ok: false, message: MESSAGES.unknown };
                }

                if( !verdict.relevant ) return await rejectSpontaneous( supabase, record, journal, { projectId, userId: user.id, reason: verdict.reason, model: run.model } );

                goalRelevance = toGoalRelevance( verdict, run.model );

            }

            updated = await updateJournal( supabase, journal, {
                ...( goalRelevance ? { goal_relevance: goalRelevance } : {} ),
                analysis,
                ai_score: analysis.score,
                verification: analysis.verification,
                model: run.model,
                analyzed_at: analysis.analyzedAt,
                analysis_runs: journal.analysis_runs + 1,
                analysis_status: "analyzed",
            } );

        }

        if( !updated ) return { ok: false, message: MESSAGES.conflict };

        return { ok: true, journal: toJournalView( updated ) };

    } catch( e ) {

        // confirmReport (an empty 単発 report that was found relevant) ends in redirect(): let it through
        if( isNextRedirect( e ) ) throw e;

        console.error( "[journey] analyzeReport", errorMessage( e ) );
        return { ok: false, message: MESSAGES.unknown };

    }

};

function describeConfirmError( e: unknown ): string {

    const text = errorMessage( e );

    if( text.includes( "journal_required" ) ) return MESSAGES.notReady;
    if( text.includes( "record_not_active" ) || text.includes( "レポート待ちではありません" ) ) return MESSAGES.notReviewing;
    if( text.includes( "node_already_completed" ) ) return "このタスクはすでに完了しています。";
    if( text.includes( "spontaneous_not_relevant" ) ) return MESSAGES.spontaneousNeedsAi;
    if( text.includes( "xp_conflict" ) ) return "経験値が同時に更新されました。もう一度お試しください。";

    return MESSAGES.unknown;

}

/**
 * The user confirms the AI summary (or, after a failed analysis, claims without AI): awards the
 * XP once and opens the reward page.
 */
export const confirmReport = async ( recordId: number, projectId: string ): Promise<ReportActionResult> => {

    let recordIdOut: number;

    try {

        const supabase = await createActionClient();
        const user = await requireUser( supabase );

        const record = await loadRecord( supabase, recordId, projectId, user.id );
        if( !record ) return { ok: false, message: MESSAGES.notReviewing };

        if( record.status === "completed" ) {

            // double click: already rewarded
            recordIdOut = recordId;

        } else {

            if( record.status !== "reviewing" ) return { ok: false, message: MESSAGES.notReviewing };

            let journal = await recoverStaleJournal( supabase, await loadJournal( supabase, recordId ) );
            if( !journal ) return { ok: false, message: MESSAGES.notReady };
            if( journal.analysis_status === "analyzing" ) return { ok: false, message: MESSAGES.analyzing, journal: toJournalView( journal ) };

            // a 単発タスク is confirmed only with the AI's "relevant to the goal" verdict (no claim without AI)
            if( record.node_id === null ) {
                const relevant = asGoalRelevance( journal.goal_relevance )?.relevant === true;
                if( !relevant || ( journal.analysis_status !== "analyzed" && journal.analysis_status !== "skipped" ) ) return { ok: false, message: MESSAGES.spontaneousNeedsAi, journal: toJournalView( journal ) };
            }

            const evidenceItems = asEvidenceItems( journal.evidence );

            if( journal.analysis_status === "analyzed" ) {

                // a file the AI never looked at can't go into an analysed report
                if( evidenceAddedAfterAnalysis( evidenceItems, asJourneyAnalysis( journal.analysis ) ).length > 0 ) return { ok: false, message: MESSAGES.evidenceNotAnalyzed, journal: toJournalView( journal ) };

                // keep the text the score was computed from
                const basedOn = asJourneyAnalysis( journal.analysis )?.reflection;

                if( basedOn && JSON.stringify( basedOn ) !== JSON.stringify( storedReflection( journal ) ) ) {
                    journal = await updateJournal( supabase, journal, reflectionColumns( basedOn ) );
                    if( !journal ) return { ok: false, message: MESSAGES.conflict };
                }

            }
            else if( journal.analysis_status === "failed" ) {

                const reflection = validateReport( storedReflection( journal ), { hasEvidence: evidenceItems.length > 0 } );
                if( !reflection.ok ) return { ok: false, message: MESSAGES.invalidReflection, errors: reflection.errors, journal: toJournalView( journal ) };

                // everything was deleted after the failed run: it is an empty report (score 0)
                if( isReportEmpty( reflection.value, evidenceItems.length ) ) {
                    journal = await updateJournal( supabase, journal, { ...reflectionColumns( EMPTY_REFLECTION ), analysis_status: "skipped", ai_score: 0, verification: "self_report" } );
                    if( !journal ) return { ok: false, message: MESSAGES.conflict };
                }

            }
            else if( journal.analysis_status === "skipped" ) {

                // an empty report (a retry after a failed award); it stays empty
                if( evidenceItems.length > 0 || !isReportEmpty( storedReflection( journal ), 0 ) ) return { ok: false, message: MESSAGES.notReady, journal: toJournalView( journal ) };

            }
            else return { ok: false, message: MESSAGES.notReady, journal: toJournalView( journal ) };

            const award = await awardTaskCompletion( supabase, { recordId, projectId, userId: user.id } );
            recordIdOut = award.recordId;
            await refreshPhaseReview(supabase, projectId, record.phase_id).catch(error => console.warn("[phase] readiness sync", errorMessage(error)));

            // tick the saved next action (best-effort, never blocks the reward)
            if( !award.alreadyCompleted && record.node_id ) await markNextActionProgress( supabase, projectId, record.node_id );

        }

    } catch( e ) {

        console.error( "[journey] confirmReport", errorMessage( e ) );
        return { ok: false, message: describeConfirmError( e ) };

    }

    redirect( `/project/${projectId}/task_complete?recordId=${recordIdOut}` );

};

/**
 * 何も書かずに提出 (MVP 8.6): a report with no answers and no files. No AI run: the journal goes
 * to 'skipped' with ai_score 0 (shown as レポート未記入, never as an AI review), then the reward
 * is awarded like any confirmed report (AI factor ×1.00).
 */
export const submitEmptyReport = async ( recordId: number, projectId: string, input: { reflection: unknown } ): Promise<ReportActionResult> => {

    try {

        const supabase = await createActionClient();
        const user = await requireUser( supabase );

        const record = await loadRecord( supabase, recordId, projectId, user.id );
        if( !record ) return { ok: false, message: MESSAGES.notReviewing };

        // a double click after the reward: confirmReport redirects to the reward page
        if( record.status !== "completed" ) {

            if( record.status !== "reviewing" ) return { ok: false, message: MESSAGES.notReviewing };

            const journal = await ensureJournal( supabase, record, projectId, user.id );
            if( journal.confirmed_at ) return { ok: false, message: MESSAGES.confirmed };
            if( journal.analysis_status === "analyzing" ) return { ok: false, message: MESSAGES.analyzing, journal: toJournalView( journal ) };

            // 単発タスク: the empty report still goes through the goal-relevance check (analyzeReport),
            // which sends it with score 0 when the task is relevant
            if( record.node_id === null && journal.analysis_status !== "skipped" ) {
                if( journal.analysis_status !== "draft" && journal.analysis_status !== "failed" ) return { ok: false, message: MESSAGES.notReady, journal: toJournalView( journal ) };
                return analyzeReport( recordId, projectId, { reflection: input.reflection } );
            }

            if( journal.analysis_status !== "skipped" ) {

                // only a report that has nothing yet (an analysed one is confirmed with its score)
                if( journal.analysis_status !== "draft" && journal.analysis_status !== "failed" ) return { ok: false, message: MESSAGES.notReady, journal: toJournalView( journal ) };
                // what the form holds now (the blur-saved draft may lag behind)
                const reflection = validateReport( input.reflection, { hasEvidence: false } );
                if( !reflection.ok || !isReportEmpty( reflection.value, asEvidenceItems( journal.evidence ).length ) ) return { ok: false, message: MESSAGES.notEmpty, journal: toJournalView( journal ) };

                const skipped = await updateJournal( supabase, journal, { ...reflectionColumns( EMPTY_REFLECTION ), analysis_status: "skipped", ai_score: 0, verification: "self_report" } );
                if( !skipped ) return { ok: false, message: MESSAGES.conflict };

            }

        }

    } catch( e ) {

        console.error( "[journey] submitEmptyReport", errorMessage( e ) );
        return { ok: false, message: MESSAGES.unknown };

    }

    // awards the XP and redirects to the reward page
    return confirmReport( recordId, projectId );

};

/**
 * 作業に戻る: back to the paused timer (time kept). Reflections, the analysis and the run count
 * are kept; after finishing again the user can confirm it or re-analyse with the new time.
 */
export const resumeWork = async ( recordId: number, projectId: string ): Promise<ReportActionResult> => {

    try {

        const supabase = await createActionClient();
        const user = await requireUser( supabase );

        const record = await loadRecord( supabase, recordId, projectId, user.id );
        if( !record || record.status !== "reviewing" ) return { ok: false, message: MESSAGES.notReviewing };

        const journal = await recoverStaleJournal( supabase, await loadJournal( supabase, recordId ) );

        if( journal ) {

            if( journal.confirmed_at ) return { ok: false, message: MESSAGES.confirmed };
            if( journal.analysis_status === "analyzing" ) return { ok: false, message: MESSAGES.analyzing, journal: toJournalView( journal ) };

            if( journal.analysis_status === "needs_clarification" ) {

                // unanswered questions are dropped (marked skipped)
                const settled = await updateJournal( supabase, journal, {
                    analysis_status: hasUsableAnalysis( journal ) ? "analyzed" : "draft",
                    clarifications: settlePendingClarifications( asClarifications( journal.clarifications ), journal.clarification_rounds, null ),
                } );

                if( !settled ) return { ok: false, message: MESSAGES.conflict };

            }

        }

        const { data, error } = await supabase
            .from( "records" )
            .update( { status: "paused", ended_at: null, ...reopenedTimer( record ) } )
            .eq( "id", recordId ).eq( "project_id", projectId ).eq( "status", "reviewing" )
            .select( "id" );

        if( error ) throw new Error( error.message );
        if( !data?.length ) return { ok: false, message: MESSAGES.notReviewing };

    } catch( e ) {

        console.error( "[journey] resumeWork", errorMessage( e ) );
        return { ok: false, message: MESSAGES.unknown };

    }

    redirect( `/project/${projectId}/onair` );

};

/** The record + journal a report edit needs, or the reason it can't be edited now. */
async function loadEditableJournal( recordId: number, projectId: string ) {

    const supabase = await createActionClient();
    const user = await requireUser( supabase );

    const record = await loadRecord( supabase, recordId, projectId, user.id );
    if( !record || record.status !== "reviewing" ) return { error: MESSAGES.notReviewing, journal: null } as const;

    const journal = await ensureJournal( supabase, record, projectId, user.id );
    if( journal.confirmed_at ) return { error: MESSAGES.confirmed, journal: null } as const;
    if( journal.analysis_status === "analyzing" ) return { error: MESSAGES.analyzing, journal } as const;

    return { supabase, user, journal } as const;

}

/**
 * Uploads one evidence file (photo / video / audio) of the pending report. Allowed while a run is
 * left, so a new file can always be analysed before confirming.
 */
export const uploadEvidence = async ( recordId: number, projectId: string, formData: FormData ): Promise<EvidenceActionResult> => {

    try {

        if( !isEvidenceAnalysisAvailable() ) return { ok: false, message: MESSAGES.evidenceUnavailable };

        const file = formData.get( "file" );
        if( !( file instanceof File ) ) return { ok: false, message: MESSAGES.evidenceUploadFailed };

        const check = validateEvidenceFile( file );
        if( !check.ok ) return { ok: false, message: check.error };

        const loaded = await loadEditableJournal( recordId, projectId );
        if( "error" in loaded ) return { ok: false, message: loaded.error ?? MESSAGES.unknown, journal: loaded.journal ? toJournalView( loaded.journal ) : undefined };

        const { supabase, user, journal } = loaded;
        const view = toJournalView( journal );

        if( journal.analysis_status === "needs_clarification" ) return { ok: false, message: MESSAGES.evidenceClarifying, journal: view };
        if( journal.analysis_runs >= MAX_ANALYSIS_RUNS ) return { ok: false, message: MESSAGES.evidenceNoRuns, journal: view };

        const items = asEvidenceItems( journal.evidence );
        if( items.length >= MAX_EVIDENCE ) return { ok: false, message: MESSAGES.evidenceLimit, journal: view };

        const id = crypto.randomUUID();
        const path = evidencePath( user.id, projectId, recordId, id, check.ext );

        const { error: uploadError } = await supabase.storage.from( EVIDENCE_BUCKET ).upload( path, file, { contentType: check.mime, upsert: false } );

        if( uploadError ) {
            console.error( "[journey] evidence upload", uploadError.message );
            return { ok: false, message: MESSAGES.evidenceUploadFailed, journal: view };
        }

        const item: EvidenceItem = { id, path, kind: check.kind, mime: check.mime, name: cleanEvidenceName( file.name ), size: file.size, uploadedAt: new Date().toISOString() };

        const updated = await updateJournal( supabase, journal, { evidence: [ ...items, item ] } ).catch( e => { console.error( "[journey] evidence save", errorMessage( e ) ); return null; } );

        if( !updated ) {
            await removeEvidenceFiles( supabase, [ path ] );
            return { ok: false, message: MESSAGES.conflict, journal: view };
        }

        return { ok: true, journal: toJournalView( updated ), evidence: await withSignedUrls( supabase, asEvidenceItems( updated.evidence ) ) };

    } catch( e ) {

        console.error( "[journey] uploadEvidence", errorMessage( e ) );
        return { ok: false, message: MESSAGES.unknown };

    }

};

/** Deletes one evidence file of the pending report (an analysis made with it keeps its report). */
export const deleteEvidence = async ( recordId: number, projectId: string, evidenceId: string ): Promise<EvidenceActionResult> => {

    try {

        const loaded = await loadEditableJournal( recordId, projectId );
        if( "error" in loaded ) return { ok: false, message: loaded.error ?? MESSAGES.unknown, journal: loaded.journal ? toJournalView( loaded.journal ) : undefined };

        const { supabase, user, journal } = loaded;
        const items = asEvidenceItems( journal.evidence );
        const target = items.find( e => e.id === evidenceId );

        let current = journal;

        if( target ) {

            const updated = await updateJournal( supabase, journal, { evidence: items.filter( e => e.id !== evidenceId ) } );
            if( !updated ) return { ok: false, message: MESSAGES.conflict, journal: toJournalView( journal ) };
            current = updated;

            if( isEvidencePathFor( target.path, user.id, projectId, recordId ) ) await removeEvidenceFiles( supabase, [ target.path ] );

        }

        return { ok: true, journal: toJournalView( current ), evidence: await withSignedUrls( supabase, asEvidenceItems( current.evidence ) ) };

    } catch( e ) {

        console.error( "[journey] deleteEvidence", errorMessage( e ) );
        return { ok: false, message: MESSAGES.unknown };

    }

};
