/** Phase draft scoring (relevance) and phase transition judge. All limits in one place. */
export const PASS = 70;
export const DISCUSS = 40;
/** AI runs per project and Tokyo day (mirrored in the DB function `phase_ai_usage_consume`). */
export const SCORE_CAP = 10;
export const JUDGE_CAP = 3;
export const APPROVAL_TTL_MS = 30 * 60_000;

export type ScoreBand = "pass" | "discuss" | "rewrite";

export function scoreBand(score: number): ScoreBand {
    return score >= PASS ? "pass" : score >= DISCUSS ? "discuss" : "rewrite";
}
