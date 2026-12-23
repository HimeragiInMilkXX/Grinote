import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { computeJourneyStats, loadJourneyEntries } from "@/lib/journey/history";
import { loadProjectPauses } from "@/lib/phases/status-data";
import { loadInventorySummary } from "@/lib/inventory/data";
import { normalizeWorkDays } from "@/lib/projects/work-days";

/** What the project settings show as "連続日数 / 記録" (docs/ui-migration.md Q93, Q104, Q110). */
export interface StreakRecord {
    /** effective streak: the same number as the character page and the dashboard (streak restores included) */
    current: number;
    /** highest streak ever reached; never below the current one */
    record: number;
}

/** Never throws: a failed read shows the stored streak and no record beyond it. */
export async function loadStreakRecord( supabase: SupabaseClient, project: Pick<Project, "id" | "created_at" | "work_days" | "streak">, userId: string ): Promise<StreakRecord> {

    const stored = Number( project.streak ) || 0;

    try {

        const now = new Date();

        const [ inventory, entries, pauses ] = await Promise.all( [
            loadInventorySummary( supabase, project.id, userId ),
            loadJourneyEntries( supabase, project.id ),
            loadProjectPauses( supabase, project.id, now ),
        ] );

        const stats = computeJourneyStats( entries, {
            created_at: new Date( project.created_at ).toISOString(),
            work_days: normalizeWorkDays( project.work_days ),
            pauses,
        }, now );

        const current = inventory?.streak.effective ?? stored;
        return { current, record: Math.max( stats.longestStreak, current ) };

    } catch( e ) {

        console.error( "[settings] streak record", e instanceof Error ? e.message : e );
        return { current: stored, record: stored };

    }

}
