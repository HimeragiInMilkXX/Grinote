import { describe, expect, it } from "vitest";
import { analyzeStreak, computeLongestStreak, pauseIntervalsFromEvents, streakLookbackKey } from "./streaks";

describe("paused project streaks", () => {
    it("preserves completed days and does not count unworked pause days", () => {
        const pauseIntervals = pauseIntervalsFromEvents([
            { status: "paused", created_at: "2026-12-02T08:30:00Z" },
            { status: "active", created_at: "2026-12-06T00:00:00Z" },
        ], "Asia/Tokyo");
        const input = { completionDayKeys: ["2026-12-01", "2026-12-02", "2026-12-06"], todayKey: "2026-12-06", workDays: [], pauseIntervals };
        expect(analyzeStreak(input).current).toBe(3);
        expect(computeLongestStreak(input)).toBe(3);
        expect(analyzeStreak({ ...input, todayKey: "2026-12-08" }).current).toBe(0);
    });

    it("freezes an open pause even beyond the normal calendar-day lookback", () => {
        const pauseIntervals = [{ start: "2025-01-03", end: null }];
        const todayKey = "2026-12-12";
        expect(streakLookbackKey(todayKey, 3, pauseIntervals)).toBe("2024-12-31");
        expect(analyzeStreak({ completionDayKeys: ["2025-01-01", "2025-01-02"], todayKey, workDays: [], maxLookbackDays: 3, pauseIntervals }).current).toBe(2);
    });
});
