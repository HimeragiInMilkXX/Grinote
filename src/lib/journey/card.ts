/**
 * The slanted record cards of the journey (Figma `Journey record` / `Card / JourneySpecialRecord`). Pure and unit-tested;
 * the page builds one card per entry on the server and hands them to the client list.
 */

import { isEmptyReportJournal } from "./journal";
import type { JourneyEntry } from "./history";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";

export type JourneyChipKind = "legacy" | "empty" | "no_ai" | "score";
export type JourneyScoreTone = "high" | "mid" | "low";

export type JourneyCard = {
    recordId: number;
    /** "2026/11/24(火) 20:50" */
    when: string;
    title: string;
    spontaneous: boolean;
    phaseTitle: string | null;
    lootCount: number;
    evidenceCount: number;
    chip: { kind: JourneyChipKind; label: string; tone?: JourneyScoreTone };
    xp: number;
    /** 予定 / 集中 / セッション / 休憩 / Lv, in the order the card shows them */
    facts: string[];
    /** the AI's conclusion, or the explanation of a special record; "" when there is nothing to say */
    line: string;
};

const SPECIAL_LINES: Record<Exclude<JourneyChipKind, "score">, string> = {
    legacy: "この記録にはジャーニーレポートがありません（4.0以前）",
    empty: "レポート未記入（スコア0・AI評価ボーナスなし ×1.00）",
    no_ai: "AI評価なしで完了（倍率 ×1.00）",
};

export const scoreToneOf = ( score: number ): JourneyScoreTone => score >= 75 ? "high" : score >= 50 ? "mid" : "low";

export function toJourneyCard( entry: JourneyEntry & { evidence: readonly unknown[] }, options: { phaseTitle?: string; formatWhen: ( iso: string ) => string; formatMinutes: ( minutes: number, empty?: string ) => string } ): JourneyCard {

    const { journal, breakdown, timer } = entry;
    const analysis = journal?.analysis ?? null;
    const levelUp = !!breakdown && breakdown.after.level > breakdown.before.level;

    const chip: JourneyCard[ "chip" ] = !journal ? { kind: "legacy", label: "旧バージョン" }
        : isEmptyReportJournal( journal ) ? { kind: "empty", label: "スコア 0" }
        : journal.aiScore === null || !analysis ? { kind: "no_ai", label: "AI分析なし" }
        : { kind: "score", label: `AI ${journal.aiScore}`, tone: scoreToneOf( journal.aiScore ) };

    const facts = [
        `予定 ${ options.formatMinutes( entry.estimatedMinutes ) }`,
        `集中 ${ options.formatMinutes( entry.actualMinutes, "0分" ) }${ timer ? `（${ timer.sessions }セッション）` : "" }`,
        ...( timer ? [ `休憩 ${ timer.breaks }回・${ options.formatMinutes( timer.breakMs / 60000, "0分" ) }` ] : [] ),
        ...( breakdown ? [ `Lv.${ breakdown.before.level }${ levelUp ? ` → Lv.${ breakdown.after.level }` : "" }（累計 ${ Math.round( breakdown.after.totalXp ) } XP）` ] : [] ),
    ];

    return {
        recordId: entry.recordId,
        when: options.formatWhen( entry.completedAt ),
        title: entry.taskName,
        spontaneous: entry.spontaneous,
        phaseTitle: options.phaseTitle ?? null,
        lootCount: entry.loot?.grants.length ?? 0,
        evidenceCount: analysis?.evidence?.length ?? entry.evidence.length,
        chip,
        xp: entry.xp,
        facts,
        line: chip.kind === "score" && analysis ? stripTrailingPeriods( analysis.conclusion ) : chip.kind === "score" ? "" : SPECIAL_LINES[ chip.kind ],
    };

}
