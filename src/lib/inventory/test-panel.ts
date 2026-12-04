/**
 * The /test page (inventory simulation panel) and its debug overrides work only in development,
 * or when ENABLE_TEST_PANEL=1 is set (e.g. a staging deploy).
 */
export function isTestPanelEnabled(): boolean {

    return process.env.NODE_ENV !== "production" || process.env.ENABLE_TEST_PANEL === "1";

}
