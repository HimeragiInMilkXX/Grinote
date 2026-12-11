/**
 * Onboarding tutorial (MVP 8.7: disabled). Same pattern as `NEXT_ACTION_ENABLED`.
 * Off means: no first-visit dialog on /dashboard, no step panel in a project, and `useTutorialStep`
 * is a no-op (no server call, no toasts, no starter pack). Code and data are kept; flip the flag to restore it.
 */
export const TUTORIAL_ENABLED = false;
