/**
 * Goal notices (task goal time / daily goal), MVP 8.7. Pure rule + the once-per-record claim.
 * The notices are fired by `components/timer/goal-notice-watcher.tsx` on every signed-in page.
 */

export type GoalKind = "task" | "day";

export interface GoalInput {
    /** focus of the running record, live (ms) */
    liveFocusMs: number;
    /** the task's time_limit (ms; 0 = no goal) */
    taskGoalMs: number;
    /** the project's daily_time_goal (ms; 0 = no goal) */
    dailyGoalMs: number;
    /** today's focus of the project's other records (ms) */
    todayOtherFocusMs: number;
}

/**
 * Which goals the running record has reached. The daily goal only counts when this record crosses it
 * (a goal reached before the task started is not news).
 */
export function reachedGoals( input: GoalInput ): Record<GoalKind, boolean> {

    const { liveFocusMs, taskGoalMs, dailyGoalMs, todayOtherFocusMs } = input;

    return {
        task: taskGoalMs > 0 && liveFocusMs >= taskGoalMs,
        day: dailyGoalMs > 0 && todayOtherFocusMs < dailyGoalMs && todayOtherFocusMs + liveFocusMs >= dailyGoalMs,
    };

}

/** Each goal notice fires once per record, also across reloads and tabs. */
export const goalNoticeKey = ( recordId: number, goal: GoalKind ) => `grinote:goal-notified:${recordId}:${goal}`;

/** True the first time it is called for this record and goal (localStorage); true when storage is blocked. */
export function claimGoalNotice( recordId: number, goal: GoalKind ): boolean {

    try {
        const key = goalNoticeKey( recordId, goal );
        if( localStorage.getItem( key ) ) return false;
        localStorage.setItem( key, String( Date.now() ) );
        return true;
    } catch {
        return true;
    }

}

/** Whether the notice was already claimed (no side effect). */
export function isGoalNoticeClaimed( recordId: number, goal: GoalKind ): boolean {

    try {
        return !!localStorage.getItem( goalNoticeKey( recordId, goal ) );
    } catch {
        return false;
    }

}
