"use server";

import { revalidatePath } from "next/cache";
import { getProject } from "@/lib/projects";
import { asEvidenceItems, isEvidencePathFor, type EvidenceView } from "@/lib/journey/evidence";
import { removeEvidenceFiles, withSignedUrls } from "@/lib/journey/evidence-db";
import { computeJourneyStats, loadJourneyEntries, type JourneyEntry, type JourneyStats } from "@/lib/journey/history";
import { loadJournal, updateJournal } from "@/lib/journey/journal-db";
import { normalizeWorkDays } from "@/lib/projects/work-days";
import { createActionClient } from "@/utils/supabase/actions";
import { createClient, requireUser } from "@/utils/supabase/server";
import { errorMessage } from "@/utils/utils";
import { loadInventorySummary } from "@/lib/inventory/data";
import { INVENTORY_CONFIG } from "@/lib/inventory/config";
import { loadProjectPauses } from "@/lib/phases/status-data";
import { loadRoadmap } from "@/lib/phases/data";
import { resolveViewedPhase } from "@/lib/phases/roadmap";
import type { ProjectPhase } from "@/lib/phases/types";

/** A journey entry with its uploaded files (signed URLs for display). */
export type JourneyEntryView = JourneyEntry & { evidence: EvidenceView[] };

export interface JourneyData {
    phase: ProjectPhase | null;
    cumulative: boolean;
    phaseTitles: Record<string, string>;
    stats: JourneyStats;
    entries: JourneyEntryView[];
    /** record id of a finished task whose report is still pending */
    pendingReportId: number | null;
    /** time bonus accumulator: each `per` gives a recipe/discovery choice (null when the inventory can't be read) */
    timeBonus: { value: number; per: number } | null;
}

export const getJourney = async ( projectId: string, requestedPhase?: string | string[], requestedScope?: string | string[] ): Promise<JourneyData> => {

    // ownership check (redirects to /login without a user)
    const project: Project = await getProject( projectId );

    const supabase = await createClient();

    const user = await requireUser( supabase );

    const { phases } = await loadRoadmap(supabase, projectId);
    const phase = resolveViewedPhase(phases, requestedPhase);
    const cumulative = requestedScope === "project";
    const historyPhase = cumulative ? null : phase;
    const reportPhase = cumulative ? phases.find(option => option.status === "active") : historyPhase;
    const statsNow = historyPhase?.closed_at ? new Date(historyPhase.closed_at) : new Date();
    const [ entries, pending, inventory, pauses ] = await Promise.all( [
        cumulative || (historyPhase && (historyPhase.status === "active" || historyPhase.status === "completed"))
            ? loadJourneyEntries(supabase, projectId, { phaseId: historyPhase?.id }) : [],
        reportPhase?.status === "active" ? supabase.from("records").select("id").eq("project_id", projectId)
            .eq("phase_id", reportPhase.id).eq("status", "reviewing").limit(1) : null,
        cumulative ? loadInventorySummary(supabase, projectId, user.id) : null,
        cumulative || historyPhase ? loadProjectPauses(supabase, projectId, statsNow) : [],
    ] );

    if( pending?.error ) throw new Error( pending.error.message );

    const signed = await withSignedUrls( supabase, entries.flatMap( e => e.journal?.evidence ?? [] ) );
    const byPath = new Map( signed.map( v => [ v.path, v ] ) );
    const stats = computeJourneyStats(entries, {
        created_at: historyPhase?.activated_at ?? new Date(project.created_at).toISOString(),
        work_days: normalizeWorkDays(project.work_days),
        pauses,
    }, statsNow);
    // Streak restores belong to the project inventory.
    if( inventory ) stats.currentStreak = inventory.streak.effective;

    return {
        phase,
        cumulative,
        phaseTitles: cumulative ? Object.fromEntries(phases.map(option => [option.id, option.title])) : {},
        stats,
        timeBonus: inventory ? { value: inventory.state.timeBonus, per: INVENTORY_CONFIG.timeBonusPerChoice } : null,
        entries: entries.map( e => ( { ...e, evidence: ( e.journal?.evidence ?? [] ).map( item => byPath.get( item.path ) ?? { ...item, url: null } ) } ) ),
        pendingReportId: pending?.data?.[0]?.id ?? null,
    };

};

/**
 * Deletes an uploaded file of a completed task. Allowed after confirmation: the media are no
 * longer used, only the AI's analysis of them (which stays). The DB guard lets a confirmed
 * journal lose evidence items and nothing else.
 */
export const deleteJourneyEvidence = async ( recordId: number, projectId: string, evidenceId: string ): Promise<{ ok: true } | { ok: false; message: string }> => {

    try {

        const supabase = await createActionClient();
        const user = await requireUser( supabase );

        const { data: record, error } = await supabase
            .from( "records" ).select( "id, status" )
            .eq( "id", recordId ).eq( "project_id", projectId ).eq( "user_id", user.id )
            .maybeSingle();

        if( error ) throw new Error( error.message );
        if( !record || record.status !== "completed" ) return { ok: false, message: "この記録の証拠は削除できません。" };

        const journal = await loadJournal( supabase, recordId );
        if( !journal ) return { ok: false, message: "この記録の証拠は削除できません。" };

        const items = asEvidenceItems( journal.evidence );
        const target = items.find( e => e.id === evidenceId );

        if( target ) {

            // the raw jsonb is filtered (not re-serialised), so the remaining items stay byte-for-byte equal for the guard
            const remaining = ( Array.isArray( journal.evidence ) ? journal.evidence : [] ).filter( e => !( e && typeof e === "object" && ( e as { id?: unknown } ).id === evidenceId ) );

            const updated = await updateJournal( supabase, journal, { evidence: remaining } );
            if( !updated ) return { ok: false, message: "別の画面で記録が更新されました。ページを再読み込みしてください。" };

            if( isEvidencePathFor( target.path, user.id, projectId, recordId ) ) await removeEvidenceFiles( supabase, [ target.path ] );

        }

        revalidatePath( `/project/${projectId}/journey` );

        return { ok: true };

    } catch( e ) {

        console.error( "[journey] deleteJourneyEvidence", errorMessage( e ) );
        return { ok: false, message: "証拠を削除できませんでした。もう一度お試しください。" };

    }

};
