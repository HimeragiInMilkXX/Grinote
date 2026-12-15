"use server";

/**
 * 単発タスク (MVP 8.8): start a one-time task that isn't in the goal tree.
 * 1. `checkSpontaneousTask`: the AI decides whether the task serves the project's final goal (it may
 *    ask up to MAX_PRECHECK_ROUNDS rounds of questions). Only a relevant task gets a signed token.
 * 2. `startSpontaneousTask`: needs that token for exactly this draft, re-checks the gate, then creates
 *    the record (node_id null, `spontaneous` snapshot) and opens the on-air page.
 */

import { redirect } from "next/navigation";
import { capOutline } from "@/lib/journey/prompt";
import { intervalToMinutes } from "@/lib/rewards/breakdown";
import { createClient, requireUser } from "@/utils/supabase/server";
import { createActionClient } from "@/utils/supabase/actions";
import { createTimer } from "@/lib/timer/machine";
import { timerChoiceSchema } from "@/lib/timer/choice-schema";
import { ruleTimerSuggestion, type TimerSuggestion } from "@/lib/timer/suggest";
import { runTimerSuggestion } from "@/lib/timer/suggest-ai";
import { errorMessage, intervalToDurationObject } from "@/utils/utils";
import { requireActivePhase } from "@/lib/phases/data";
import { loadSpontaneousGate } from "@/lib/spontaneous/data";
import { canClarifyMore, MAX_PRECHECK_ROUNDS } from "@/lib/spontaneous/relevance";
import { runSpontaneousRelevance } from "@/lib/spontaneous/run";
import { normalizeDraft, spontaneousFormSchema, toSnapshot, type SpontaneousDraft } from "@/lib/spontaneous/schema";
import { draftHash, precheckSecret, signPrecheckToken, verifyPrecheckToken } from "@/lib/spontaneous/token";
import type { TimerChoice } from "@/lib/timer/types";

export type SpontaneousDraftInput = {
    task_name: string;
    description?: string;
    time_limit?: { hours: number; minutes: number; seconds: number };
};

/** One answered question of an earlier pre-check round. */
export type ClarificationInput = { round: number; question: string; answer: string };

export type CheckSpontaneousResult =
    | { ok: true; status: "relevant"; reason: string; token: string }
    | { ok: true; status: "clarify"; round: number; questions: string[]; reason: string }
    | { ok: true; status: "irrelevant"; reason: string }
    | { ok: false; message: string };

const MESSAGES = {
    invalidDraft: "入力内容を確認してください。",
    blocked: "いまは単発タスクを始められません。",
    notFound: "プロジェクトが見つかりません。",
    unavailable: "AIが利用できないため、単発タスクを始められません。時間をおいてもう一度お試しください。",
    start: "単発タスクを開始できませんでした。",
    token: "確認の有効期限が切れたか、内容が変わりました。もう一度「開始」からやり直してください。",
    timer: "タイマーの選択が正しくありません。",
} as const;

const clip = ( text: string, max: number ) => text.trim().slice( 0, max );

function parseClarifications( raw: unknown ): ClarificationInput[] | null {

    if( raw === undefined ) return [];
    if( !Array.isArray( raw ) || raw.length > MAX_PRECHECK_ROUNDS * 2 ) return null;

    const out: ClarificationInput[] = [];

    for( const item of raw ) {
        if( !item || typeof item !== "object" ) return null;
        const { round, question, answer } = item as Record<string, unknown>;
        if( typeof round !== "number" || !Number.isInteger( round ) || round < 1 || round > MAX_PRECHECK_ROUNDS || typeof question !== "string" || typeof answer !== "string" ) return null;
        out.push( { round, question: clip( question, 200 ), answer: clip( answer, 500 ) } );
    }

    return out;

}

/** The pre-start AI check. Never starts anything. */
export const checkSpontaneousTask = async ( projectId: string, draftInput: SpontaneousDraftInput, clarificationsInput?: ClarificationInput[] ): Promise<CheckSpontaneousResult> => {

    try {

        const parsed = spontaneousFormSchema.safeParse( draftInput );
        if( !parsed.success ) return { ok: false, message: MESSAGES.invalidDraft };

        const clarifications = parseClarifications( clarificationsInput );
        if( !clarifications ) return { ok: false, message: MESSAGES.invalidDraft };

        const supabase = await createClient();
        const user = await requireUser( supabase );

        const gate = await loadSpontaneousGate( supabase, projectId );
        if( !gate.canStart ) return { ok: false, message: MESSAGES.blocked };

        const phase = await requireActivePhase( supabase, projectId );
        const [ projectRes, nodesRes ] = await Promise.all( [
            supabase.from( "projects" ).select( "name, final_goal, description" ).eq( "id", projectId ).eq( "user_id", user.id ).maybeSingle(),
            supabase.from( "nodes" ).select( "task_name" ).eq( "project_id", projectId ).eq( "phase_id", phase.id ),
        ] );

        if( projectRes.error || !projectRes.data ) return { ok: false, message: MESSAGES.notFound };

        const draft = normalizeDraft( parsed.data );
        const roundsDone = clarifications.reduce( ( max, c ) => Math.max( max, c.round ), 0 );
        const canClarify = canClarifyMore( roundsDone );

        const run = await runSpontaneousRelevance( {
            phase: "precheck",
            project: { name: projectRes.data.name, finalGoal: projectRes.data.final_goal, description: projectRes.data.description, phaseObjective: phase.objective },
            outline: capOutline( ( nodesRes.data ?? [] ).map( n => String( n.task_name ?? "" ) ) ),
            task: { name: draft.task_name, description: draft.description, timeLimitMinutes: draft.time_limit ? intervalToMinutes( draft.time_limit ) : null },
            clarifications,
            canClarify,
        } );

        // no AI, no 単発タスク (there is no "start without AI" for it)
        if( !run.ok ) return { ok: false, message: run.message || MESSAGES.unavailable };

        if( run.result.kind === "clarify" ) return { ok: true, status: "clarify", round: roundsDone + 1, questions: run.result.questions, reason: run.result.reason };

        if( !run.result.relevant ) return { ok: true, status: "irrelevant", reason: run.result.reason };

        const precheck = {
            reason: run.result.reason,
            clarifications: clarifications.filter( c => c.answer ).map( c => ( { question: c.question, answer: c.answer } ) ),
            model: run.model,
            at: new Date().toISOString(),
        };

        const token = signPrecheckToken( { projectId, userId: user.id, phaseId: phase.id, draftHash: draftHash( draft ) }, precheck, precheckSecret() );

        return { ok: true, status: "relevant", reason: precheck.reason, token };

    } catch( e ) {

        console.error( "[spontaneous] checkSpontaneousTask", errorMessage( e ) );
        return { ok: false, message: MESSAGES.unavailable };

    }

};

/** The suggested timer for the draft (not cached: the task has no node to keep it on). */
export const getSpontaneousTimerSuggestion = async ( projectId: string, draftInput: SpontaneousDraftInput ): Promise<TimerSuggestion | null> => {

    try {

        const parsed = spontaneousFormSchema.safeParse( draftInput );
        if( !parsed.success ) return null;

        const supabase = await createClient();
        const user = await requireUser( supabase );

        const { data: project } = await supabase.from( "projects" ).select( "daily_time_goal" ).eq( "id", projectId ).eq( "user_id", user.id ).maybeSingle();
        if( !project ) return null;

        const draft = normalizeDraft( parsed.data );

        const task = {
            task_name: draft.task_name,
            description: draft.description,
            time_limit: intervalToDurationObject( draft.time_limit ?? "" ),
            isLoop: false,
        };

        const suggestion = await runTimerSuggestion( task, { dailyGoalMinutes: project.daily_time_goal ? intervalToMinutes( project.daily_time_goal as string ) : null } );

        return suggestion ?? ruleTimerSuggestion( task );

    } catch( e ) {

        console.warn( "[spontaneous] getSpontaneousTimerSuggestion", errorMessage( e ) );
        return null;

    }

};

export type StartSpontaneousResult = { ok: false; message: string };

/** Creates the 単発タスク record (needs the pre-check token of this exact draft), then opens the on-air page. */
export const startSpontaneousTask = async ( projectId: string, draftInput: SpontaneousDraftInput, token: string, choice: TimerChoice ): Promise<StartSpontaneousResult | void> => {

    const parsedDraft = spontaneousFormSchema.safeParse( draftInput );
    if( !parsedDraft.success ) return { ok: false, message: MESSAGES.invalidDraft };

    const parsedChoice = timerChoiceSchema.safeParse( choice );
    if( !parsedChoice.success ) return { ok: false, message: MESSAGES.timer };

    const supabase = await createActionClient();

    try {

        const user = await requireUser( supabase );

        const phase = await requireActivePhase( supabase, projectId );
        const draft: SpontaneousDraft = parsedDraft.data;
        const normalized = normalizeDraft( draft );

        const check = verifyPrecheckToken( token, { projectId, userId: user.id, phaseId: phase.id, draftHash: draftHash( normalized ) }, precheckSecret() );
        if( !check.ok ) return { ok: false, message: MESSAGES.token };

        // the same rules as the page: nothing pending today, nothing open
        const gate = await loadSpontaneousGate( supabase, projectId );
        if( !gate.canStart ) return { ok: false, message: gate.hasOpenRecord ? "進行中のタスク、または未提出のレポートがあります。" : "今日の予定のタスクが残っています。" };

        const timer = createTimer( parsedChoice.data.mode, parsedChoice.data.config, Date.now() );

        const { error } = await supabase.from( "records" ).insert( [ {
            user_id: user.id,
            node_id: null,
            project_id: projectId,
            phase_id: phase.id,
            timer,
            spontaneous: toSnapshot( draft, check.precheck ),
        } ] );

        if( error ) throw new Error( error.message );

    } catch( e ) {

        console.error( "[spontaneous] startSpontaneousTask", errorMessage( e ) );
        return { ok: false, message: MESSAGES.start };

    }

    redirect( `/project/${projectId}/onair` );

};
