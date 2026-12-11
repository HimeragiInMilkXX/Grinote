/** ミニツール (MVP 8.9): constants shared by the logic, the server actions and the UI. */

/** The counter runs from 0 to this (also the DB CHECK). */
export const COUNTER_MAX = 999_999;

/** Mini-timer runs kept per record (oldest dropped; also the DB CHECK). */
export const TIMER_RUNS_MAX = 20;

/** Counter clicks are saved after this quiet time (ms). */
export const SAVE_DEBOUNCE_MS = 400;

/** The floating windows sit above dialogs, the drawer and toasts; the timer above the calculator. */
export const Z_CALCULATOR = 1000;
export const Z_TIMER = 1001;

/** Longest countdown the mini timer accepts (ms): 99 h 59 min 59 s. */
export const TIMER_SET_MAX_MS = ( 99 * 3600 + 59 * 60 + 59 ) * 1000;

/** localStorage key of one record's window / timer / calculator state. */
export const miniToolsStorageKey = ( recordId: number ) => `grinote:mini-tools:${recordId}`;
