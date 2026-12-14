import "server-only";

import { loadProjectPauses } from "@/lib/phases/status-data";
import { loadProjectPhase } from "@/lib/phases/data";
import { getProject } from "@/lib/projects";
import { computeJourneyStats, loadJourneyEntries, type JourneyEntry } from "@/lib/journey/history";
import { counterPurposeOf } from "@/lib/mini-tools/counter-question";
import { hasMiniToolsUsage } from "@/lib/mini-tools/schema";
import { normalizeWorkDays } from "@/lib/projects/work-days";
import { REWARD_DAY_TIMEZONE } from "@/lib/rewards/config";
import { dateKeyInZone } from "@/lib/rewards/streaks";
import { createClient } from "@/utils/supabase/server";

/** Completed journey entries + stats of a project the user owns (getProject checks access). */
export async function loadJourney( project_id: string, phaseId?: string ) {

    const project: Project = await getProject( project_id );
    const supabase = await createClient();
    const phase = phaseId ? await loadProjectPhase(supabase, project_id, phaseId) : null;
    if (phaseId && !phase) throw new Error("フェーズが見つかりません。");
    const now = phase?.closed_at ? new Date(phase.closed_at) : new Date();
    const [entries, pauses] = await Promise.all([
        loadJourneyEntries(supabase, project_id, { phaseId }), loadProjectPauses(supabase, project_id, now),
    ]);
    const stats = computeJourneyStats(entries, { created_at: phase?.activated_at ?? new Date(project.created_at).toISOString(), work_days: normalizeWorkDays(project.work_days), pauses }, now);

    return { entries, stats };

}

export const dayKey = ( iso: string ) => dateKeyInZone( new Date( iso ), REWARD_DAY_TIMEZONE );

export const minutes = ( m: number ) => Math.round( m * 10 ) / 10;

export const cut = ( text: string | null | undefined, limit: number ) => {

    if( !text ) return null;
    return text.length > limit ? text.slice( 0, limit ) + "..." : text;

};

/** How the user worked on a task (timer, sessions, breaks, pauses). Pause reasons aren't sent. */
export function entryWorkFields( entry: JourneyEntry ) {

    const t = entry.timer;
    if( !t ) return { work: null };

    return {
        work: {
            timers: t.modes.map( m => m.mode ),
            sessions: t.sessions,
            breaks: t.breaks,
            break_minutes: minutes( t.breakMs / 60000 ),
            pauses: t.pauses,
            pause_minutes: minutes( t.pauseMs / 60000 ),
            timer_resets: t.resets,
        },
    };

}

/** AI review fields of an entry. Evidence is never sent: it is only used for scoring at completion. */
export function entryAiFields( entry: JourneyEntry ) {

    const a = entry.journal?.analysis ?? null;

    return {
        ai_score: entry.journal?.aiScore ?? null,
        verification: a?.verification ?? null,
        conclusion: a?.conclusion ?? null,
        struggles: a?.struggles || null,
        next_actions: a?.nextActions.map( n => ( { kind: n.kind, detail: n.detail } ) ) ?? [],
    };

}

/**
 * What the mini tools recorded (counter, calculator, mini timer), or null when none was used. The
 * counter purpose is the user's own answer (data, never instructions); calculations aren't recorded.
 */
export function entryMiniToolsFields( entry: JourneyEntry ) {

    const m = entry.miniTools;
    if( !hasMiniToolsUsage( m ) ) return null;

    return {
        counter: m.counter > 0 ? { value: m.counter, purpose: counterPurposeOf( entry.journal?.clarifications ?? [] ) } : null,
        calculator: m.calculator.opens > 0 || m.calculator.calculations > 0 ? { opens: m.calculator.opens, calculations: m.calculator.calculations } : null,
        timer_runs: m.timerRuns.map( r => ( {
            mode: r.mode === "down" ? "countdown" : "count_up",
            // seconds: mini-timer runs can be very short
            set_seconds: r.mode === "down" ? Math.round( r.set_ms / 1000 ) : null,
            ran_seconds: Math.round( r.elapsed_ms / 1000 ),
            reached_zero: r.finished,
        } ) ),
    };

}
