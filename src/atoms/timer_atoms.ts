import { atom } from "jotai";

/** Bumped after every timer action, so the goal-notice watcher reloads the running tasks. */
export const timerVersionAtom = atom( 0 );
