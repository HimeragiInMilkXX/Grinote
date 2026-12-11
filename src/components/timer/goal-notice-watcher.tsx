"use client";

import { getRunningGoalWatches, type GoalWatch } from "@/lib/timer/goal-watch";
import { claimGoalNotice, isGoalNoticeClaimed, reachedGoals, type GoalKind } from "@/lib/timer/goal-notice";
import { timerView } from "@/lib/timer/view";
import { formatMinutes } from "@/components/project/journey/format";
import { notifyTimer } from "@/components/project/onair/timer/timer-notify";
import { timerVersionAtom } from "@/atoms/timer_atoms";
import { useAtomValue } from "jotai";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const POLL_MS = 60_000;
const minutes = ( ms: number ) => formatMinutes( ms / 60_000, "0分" );

/**
 * Fires the goal notices (task goal time, daily goal) for every running task of the user, on every
 * signed-in page. It loads the running tasks (on mount, every minute, on focus, after each timer
 * action and when the page changes), ticks them with the server-corrected clock, and when a goal is
 * crossed it reloads once to confirm (the task may have changed in another tab) before notifying.
 * Each notice fires once per record (localStorage, see `claimGoalNotice`). Renders nothing.
 */
export default function GoalNoticeWatcher() {

    const version = useAtomValue( timerVersionAtom );
    const pathname = usePathname();

    const watches = useRef<GoalWatch[]>( [] );
    const offset = useRef( 0 );
    const loading = useRef<Promise<void> | null>( null );
    const confirming = useRef( new Set<string>() );

    const load = useRef( () => {

        // one request at a time
        loading.current ??= getRunningGoalWatches()
            .then( result => {
                watches.current = result.watches;
                offset.current = result.serverNow - Date.now();
            } )
            .catch( () => { /* keep the last list */ } )
            .finally( () => { loading.current = null; } );

        return loading.current;

    } );

    // reload on mount, after timer actions and when the page changes
    useEffect( () => { void load.current(); }, [ version, pathname ] );

    // reload every minute and when the tab becomes visible / focused
    useEffect( () => {

        const reload = () => { if( document.visibilityState === "visible" ) void load.current(); };

        const id = setInterval( reload, POLL_MS );
        window.addEventListener( "focus", reload );
        document.addEventListener( "visibilitychange", reload );

        return () => {
            clearInterval( id );
            window.removeEventListener( "focus", reload );
            document.removeEventListener( "visibilitychange", reload );
        };

    }, [] );

    // tick every second
    useEffect( () => {

        const check = ( watch: GoalWatch, goal: GoalKind ) => {

            const key = `${watch.recordId}:${goal}`;
            if( confirming.current.has( key ) || isGoalNoticeClaimed( watch.recordId, goal ) ) return;

            confirming.current.add( key );

            // confirm with fresh data before notifying
            void load.current().then( () => {

                const fresh = watches.current.find( w => w.recordId === watch.recordId );
                if( !fresh ) return;

                const view = timerView( fresh.timer, Date.now() + offset.current );
                if( !reachedGoals( { liveFocusMs: view.liveFocusMs, taskGoalMs: fresh.taskGoalMs, dailyGoalMs: fresh.dailyGoalMs, todayOtherFocusMs: fresh.todayOtherFocusMs } )[ goal ] ) return;
                if( !claimGoalNotice( fresh.recordId, goal ) ) return;

                if( goal === "task" ) {
                    notifyTimer(
                        "タスクの目標時間に達しました！",
                        `「${fresh.projectName}」の「${fresh.taskName}」：${minutes( fresh.taskGoalMs )}集中しました。完成するか、このまま続けましょう。`,
                        { tag: `grinote-goal-task-${fresh.recordId}` }
                    );
                } else {
                    notifyTimer(
                        "今日の目標時間を達成しました！",
                        `「${fresh.projectName}」の「${fresh.taskName}」：今日は合計${minutes( fresh.todayOtherFocusMs + view.liveFocusMs )}集中しました。`,
                        { tag: `grinote-goal-day-${fresh.recordId}` }
                    );
                }

            } ).finally( () => confirming.current.delete( key ) );

        };

        const id = setInterval( () => {

            const now = Date.now() + offset.current;

            for( const watch of watches.current ) {

                const view = timerView( watch.timer, now );
                const reached = reachedGoals( { liveFocusMs: view.liveFocusMs, taskGoalMs: watch.taskGoalMs, dailyGoalMs: watch.dailyGoalMs, todayOtherFocusMs: watch.todayOtherFocusMs } );

                if( reached.task ) check( watch, "task" );
                if( reached.day ) check( watch, "day" );

            }

        }, 1000 );

        return () => clearInterval( id );

    }, [] );

    return null;

}
