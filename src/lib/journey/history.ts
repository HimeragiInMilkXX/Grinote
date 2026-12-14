/**
 * Journey timeline data: completed records with their journal, the header stats, and the
 * evidence-free summaries the AI reads (report analysis history + assistant tools).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { asRewardBreakdown, intervalToMinutes, msToMinutes, type TaskRewardBreakdown } from "@/lib/rewards/breakdown";
import { REWARD_DAY_TIMEZONE } from "@/lib/rewards/config";
import { computeCurrentStreak, computeLongestStreak, dateKeyInZone } from "@/lib/rewards/streaks";
import { NEXT_ACTION_LABELS } from "./analysis";
import { toJournalView, type JournalView, type TaskJournalRow } from "./journal";
import type { HistorySummary } from "./prompt";
import { summarizeStoredTimer } from "@/lib/timer/summary";
import type { TimerSummary } from "@/lib/timer/types";
import { asTaskLoot, type TaskLoot } from "@/lib/inventory/loot";
import { asSpontaneous } from "@/lib/spontaneous/schema";
import { loadMiniToolsForRecords } from "@/lib/mini-tools/data";
import type { MiniToolsUsage } from "@/lib/mini-tools/schema";

export interface JourneyEntry {
    recordId: number;
    phaseId: string | null;
    /** null for a 単発タスク (MVP 8.8) */
    nodeId: string | null;
    /** a 単発タスク: defined on the spot, not part of the goal tree (journey tag 「単発」) */
    spontaneous: boolean;
    taskName: string;
    taskDescription: string | null;
    startedAt: string;
    completedAt: string;
    durationMs: number;
    estimatedMinutes: number;
    actualMinutes: number;
    xp: number;
    breakdown: TaskRewardBreakdown | null;
    /** Items the task gave (inventory system); null for older records. */
    loot: TaskLoot | null;
    /** sessions / breaks / pauses / timers used; null for records before 4.5 */
    timer: TimerSummary | null;
    /** null for records completed before the journey system (4.0). */
    journal: JournalView | null;
    /** what the counter / calculator / mini timer recorded (MVP 8.9); null when none was used */
    miniTools: MiniToolsUsage | null;
}

export interface JourneyStats {
    /** focus time */
    totalWorkMs: number;
    totalBreakMs: number;
    /** focus sessions (records from 4.5 on) */
    totalSessions: number;
    completedTasks: number;
    currentStreak: number;
    longestStreak: number;
    /** ISO timestamp of the project creation. */
    startedAt: string;
}

const one = <T,>( v: T | T[] | null | undefined ): T | null => Array.isArray( v ) ? v[0] ?? null : v ?? null;

type EntryRow = {
    id: number;
    phase_id?: string | null;
    node_id: string | null;
    spontaneous?: unknown;
    started_at: string;
    completed_at: string | null;
    updated_at: string;
    duration: number | string | null;
    xp_change: number | null;
    reward_breakdown: unknown;
    loot?: unknown;
    timer?: unknown;
    nodes: { task_name: string; description: string | null; time_limit: string | null } | { task_name: string; description: string | null; time_limit: string | null }[] | null;
    task_journals: TaskJournalRow | TaskJournalRow[] | null;
};

export const JOURNEY_ENTRY_SELECT = "id, phase_id, node_id, spontaneous, started_at, completed_at, updated_at, duration, xp_change, reward_breakdown, loot, timer, nodes ( task_name, description, time_limit ), task_journals ( * )";

export function toJourneyEntry( row: EntryRow ): JourneyEntry {

    const node = one( row.nodes );
    const journalRow = one( row.task_journals );
    const breakdown = asRewardBreakdown( row.reward_breakdown );
    const durationMs = Number( row.duration ) || 0;

    const estimatedMinutes = breakdown?.inputs.estimatedMinutes
        ?? ( journalRow?.estimated_minutes != null ? Number( journalRow.estimated_minutes ) : intervalToMinutes( node?.time_limit ) );

    return {
        recordId: row.id,
        phaseId: row.phase_id ?? null,
        nodeId: row.node_id,
        spontaneous: row.node_id === null && asSpontaneous( row.spontaneous ) !== null,
        // the journal snapshot is the task of a 単発タスク (it has no node)
        taskName: journalRow?.task_name ?? node?.task_name ?? asSpontaneous( row.spontaneous )?.task_name ?? "（削除されたタスク）",
        taskDescription: journalRow?.task_description ?? node?.description ?? null,
        startedAt: row.started_at,
        completedAt: row.completed_at ?? row.updated_at,
        durationMs,
        estimatedMinutes: Number.isFinite( estimatedMinutes ) ? estimatedMinutes : 0,
        actualMinutes: msToMinutes( durationMs ),
        // total XP of the task: formula XP + loot bonus XP (duplicate recipes)
        xp: breakdown ? breakdown.awardedXp + ( breakdown.bonusXp ?? 0 ) : row.xp_change ?? 0,
        breakdown,
        loot: asTaskLoot( row.loot ),
        timer: summarizeStoredTimer( row.timer ),
        journal: journalRow ? toJournalView( journalRow ) : null,
        miniTools: null,
    };

}

/** Completed records of a project, newest first (RLS limits them to the signed-in user). */
export async function loadJourneyEntries( supabase: SupabaseClient, projectId: string, opts: { limit?: number; phaseId?: string } = {} ): Promise<JourneyEntry[]> {
    const pageSize = 200;
    const entries: JourneyEntry[] = [];
    let beforeId: number | undefined;

    // An ID cursor avoids the API row cap and keeps newer records from shifting a page boundary.
    for (;;) {
        let query = supabase.from("records").select(JOURNEY_ENTRY_SELECT)
            .eq("project_id", projectId).eq("status", "completed");
        if (opts.phaseId) query = query.eq("phase_id", opts.phaseId);
        if (opts.limit) query = query.order("completed_at", { ascending: false }).order("id", { ascending: false }).limit(opts.limit);
        else {
            query = query.order("id", { ascending: false }).limit(pageSize);
            if (beforeId !== undefined) query = query.lt("id", beforeId);
        }

        const { data, error } = await query;
        if (error) throw new Error(error.message);
        const rows = (data ?? []) as unknown as EntryRow[];
        const usage = await loadMiniToolsForRecords(supabase, rows.map(row => row.id));
        entries.push(...rows.map(row => ({ ...toJourneyEntry(row), miniTools: usage.get(row.id) ?? null })));
        if (opts.limit || rows.length < pageSize) break;
        beforeId = rows.at(-1)!.id;
    }

    return opts.limit ? entries : entries.sort((a, b) =>
        new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime() || b.recordId - a.recordId,
    );
}

export function computeJourneyStats( entries: readonly ( Pick<JourneyEntry, "durationMs" | "completedAt"> & { timer?: TimerSummary | null } )[], project: { created_at: string; work_days: readonly number[]; pauses?: import("@/lib/rewards/streaks").PauseInterval[] }, now: Date = new Date() ): JourneyStats {

    const dayKeys = entries.map( e => dateKeyInZone( new Date( e.completedAt ), REWARD_DAY_TIMEZONE ) );
    const todayKey = dateKeyInZone( now, REWARD_DAY_TIMEZONE );

    return {
        totalWorkMs: entries.reduce( ( sum, e ) => sum + ( Number.isFinite( e.durationMs ) ? e.durationMs : 0 ), 0 ),
        totalBreakMs: entries.reduce( ( sum, e ) => sum + ( e.timer?.breakMs ?? 0 ), 0 ),
        totalSessions: entries.reduce( ( sum, e ) => sum + ( e.timer?.sessions ?? 0 ), 0 ),
        completedTasks: entries.length,
        currentStreak: computeCurrentStreak( { completionDayKeys: dayKeys, todayKey, workDays: project.work_days, pauseIntervals: project.pauses } ),
        longestStreak: computeLongestStreak( { completionDayKeys: dayKeys, todayKey, workDays: project.work_days, pauseIntervals: project.pauses } ),
        startedAt: project.created_at,
    };

}

/** Evidence-free summary of one entry for the AI (null for entries without an analysis). */
export function toHistorySummary( entry: JourneyEntry ): HistorySummary | null {

    const analysis = entry.journal?.analysis;
    if( !analysis ) return null;

    return {
        date: dateKeyInZone( new Date( entry.completedAt ), REWARD_DAY_TIMEZONE ),
        task: entry.spontaneous ? `${entry.taskName}（単発タスク）` : entry.taskName,
        score: entry.journal?.aiScore ?? null,
        conclusion: analysis.conclusion,
        struggles: analysis.struggles,
        nextActions: analysis.nextActions.map( a => `${NEXT_ACTION_LABELS[ a.kind ]}: ${a.detail}` ),
    };

}
