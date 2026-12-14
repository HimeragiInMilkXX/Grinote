import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { characterAward, highestRosterGrowthStage } from "@/lib/character/roster";
import { createAdminClient } from "@/utils/supabase/admin";
import { asJourneyAnalysis } from "@/lib/journey/analysis";
import { consumeTaskEffects } from "@/lib/inventory/effects";
import { buildTaskLoot } from "@/lib/inventory/loot";
import { loadInventory, loadStreakStatus } from "@/lib/inventory/server";
import { journalToAiReview } from "./ai-review";
import { buildRewardBreakdown, intervalToMinutes, msToMinutes } from "./breakdown";
import { REWARD_DAY_TIMEZONE } from "./config";
import { calculateTaskReward } from "./engine";
import { withoutRejectedSpontaneous } from "@/lib/spontaneous/rules";
import { computeTaskStreak, dateKeyInZone, startOfDayKey } from "./streaks";

const MAX_ATTEMPTS = 3;

export interface AwardTaskResult {
    recordId: number;
    alreadyCompleted: boolean;
    xp: number;
}

/**
 * Completes a record whose report was reviewed ('reviewing', journal analysed or failed) and awards
 * its XP and loot in one DB transaction (`complete_task_with_reward`, which also confirms the
 * journal and writes the inventory). Safe to retry: a record that is already completed awards nothing.
 * Every input is read from the DB (tracked duration saved by finishTask, node estimate, AI score,
 * project XP/streak data, inventory). Streak days use the moment 完成 was pressed (`ended_at`),
 * not the moment the report was confirmed.
 */
export async function awardTaskCompletion( supabase: SupabaseClient, args: { recordId: number; projectId: string; userId: string } ): Promise<AwardTaskResult> {

    const { recordId, projectId, userId } = args;

    const { data: record, error: recordError } = await supabase
        .from( "records" )
        .select( "id, status, node_id, xp_change, duration, ended_at, nodes ( time_limit )" )
        .eq( "id", recordId ).eq( "project_id", projectId ).eq( "user_id", userId )
        .single();

    if( recordError ) throw new Error( recordError.message );

    if( record.status === "completed" ) return { recordId, alreadyCompleted: true, xp: record.xp_change ?? 0 };
    if( record.status !== "reviewing" ) throw new Error( "このタスクはレポート待ちではありません。" );

    const rawDuration = Number( record.duration );
    const durationMs = Math.max( 0, Math.round( Number.isFinite( rawDuration ) ? rawDuration : 0 ) );

    const node = record.nodes as unknown as { time_limit: string | null } | null;

    // the estimate snapshot taken at 完成 + the AI review (score and rubric)
    const { data: journal, error: journalError } = await supabase
        .from( "task_journals" )
        .select( "estimated_minutes, analysis_status, ai_score, analysis, model" )
        .eq( "record_id", recordId ).eq( "project_id", projectId )
        .maybeSingle();
    if( journalError ) throw new Error( journalError.message );

    const snapshotMinutes = journal?.estimated_minutes != null ? Number( journal.estimated_minutes ) : NaN;
    const estimatedMinutes = Number.isFinite( snapshotMinutes ) && snapshotMinutes >= 0 ? snapshotMinutes : intervalToMinutes( node?.time_limit );

    const aiReview = journalToAiReview( journal ? { analysis_status: journal.analysis_status, ai_score: journal.ai_score, analysis: journal.analysis, model: journal.model } : null );
    const analysis = aiReview.source === "ai" ? asJourneyAnalysis( journal?.analysis ) : null;
    const rubric = analysis ? { attempt: analysis.rubric.attempt.score, seriousness: analysis.rubric.seriousness.score } : null;

    // -- task streak (doesn't depend on XP, so it's read once) --
    const now = new Date();
    const endedAt = record.ended_at ? new Date( record.ended_at ) : null;
    const dayRef = endedAt && Number.isFinite( endedAt.getTime() ) && endedAt <= now ? endedAt : now;
    const todayKey = dateKeyInZone( dayRef, REWARD_DAY_TIMEZONE );
    const todayStart = startOfDayKey( todayKey, REWARD_DAY_TIMEZONE ).toISOString();

    const { data: todayRows, error: todayError } = await supabase
        .from( "records" )
        .select( "status, completed_at, updated_at, spontaneous" )
        .eq( "project_id", projectId )
        .neq( "id", recordId )
        .or( `completed_at.gte.${todayStart},and(status.eq.abandoned,updated_at.gte.${todayStart})` );

    if( todayError ) throw new Error( todayError.message );

    // a 単発タスク the AI rejected at its report isn't the user's fault: it doesn't break the streak
    const taskStreak = computeTaskStreak(
        withoutRejectedSpontaneous( todayRows ?? [] )
            .filter( r => r.status === "completed" || r.status === "abandoned" )
            .map( r => ( { status: r.status as "completed" | "abandoned", at: r.completed_at ?? r.updated_at } ) )
    );

    const requestId = randomUUID();
    const admin = createAdminClient();
    for( let attempt = 1; ; attempt++ ) {

        const { project, state: loadedState, version } = await loadInventory( supabase, projectId, userId, now );

        // project streak with restores, before and after this task's day counts
        const streakBefore = await loadStreakStatus( supabase, project, loadedState, { todayKey, excludeRecordId: recordId } );
        const streakAfter = await loadStreakStatus( supabase, project, loadedState, { todayKey, excludeRecordId: recordId, extraDayKeys: [ todayKey ] } );
        const projectStreak = streakAfter.effective;

        // -- growth stage BEFORE this reward (spec rule 2) --
        const character = project.character;
        const stage = highestRosterGrowthStage( project.roster );

        // enhancement task XP boosts (Crystal of Momentum, Shard of Ascension)
        const effects = consumeTaskEffects( loadedState );

        const inputs = {
            estimatedMinutes,
            actualMinutes: msToMinutes( durationMs ),
            projectStreak,
            taskStreak,
            ai: aiReview,
            growthStage: stage.stage,
            maxStage: stage.maxStage,
            effects: effects.used,
        };

        const result = calculateTaskReward( {
            estimatedTime: inputs.estimatedMinutes,
            actualTime: inputs.actualMinutes,
            projectStreak,
            taskStreak,
            aiScore: aiReview.score,
            growthStage: stage.stage,
            maxStage: stage.maxStage,
            effectBonus: effects.factor - 1,
        } );

        const { state, loot } = buildTaskLoot( {
            state: effects.state,
            prefs: project.prefs,
            factors: result.factors,
            rubric,
            streakBefore: streakBefore.effective,
            streakAfter: streakAfter.effective,
            dailyStreak: taskStreak + 1,
            effects: effects.used,
            rng: Math.random,
        } );

        const totalXp = result.awardedXp + loot.bonusXp;
        const plan = characterAward( character, totalXp );

        const breakdown = buildRewardBreakdown( {
            inputs, result, now,
            bonusXp: loot.bonusXp,
            characterId: character.id,
            overflowXp: plan.overflow,
            before: { totalXp: plan.before, level: character.level },
            after: { totalXp: plan.after, level: plan.levelAfter },
        } );

        const { data: rpc, error: rpcError } = await admin.rpc( "complete_task_with_reward", {
            p_record_id: recordId,
            p_duration: durationMs,
            p_xp: totalXp,
            p_breakdown: breakdown,
            p_formula_version: result.formulaVersion,
            p_loot: loot,
            p_actor_id: userId,
            p_character_id: character.id,
            p_expected_character_version: character.version,
            p_request_id: requestId,
            p_new_streak: projectStreak,
            p_inventory_state: state,
            p_expected_inventory_version: version,
            p_events: [ { kind: "loot", payload: { grants: loot.grants, mailbox: loot.mailbox.length, timeBonus: loot.timeBonus, effects: loot.effects }, xp: loot.bonusXp } ],
            p_mailbox: loot.mailbox,
        } );

        if( rpcError ) {
            // XP or inventory changed between read and write (e.g. feeding in another tab): recompute
            const conflict = rpcError.message.includes( "xp_conflict" ) || rpcError.message.includes( "inventory_conflict" );
            if( conflict && attempt < MAX_ATTEMPTS ) continue;
            throw new Error( rpcError.message );
        }

        const out = rpc as { record_id: number; already_completed: boolean; xp_change: number | null };

        return { recordId: out.record_id, alreadyCompleted: out.already_completed, xp: out.xp_change ?? 0 };

    }

}
