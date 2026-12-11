/**
 * Text for an error shown in the UI (toast, inline message). The UI is Japanese only, so:
 * - the `Error:` prefix of `String( e )` is removed,
 * - Next's masked production error and fetch failures become Japanese,
 * - any other message without a single non-ASCII character (an English message from a library or
 *   the database) is replaced by `fallback`. Our own messages are Japanese and pass through.
 */

export const DEFAULT_ERROR_TEXT = "エラーが発生しました。もう一度お試しください。";
export const NETWORK_ERROR_TEXT = "通信に失敗しました。ネットワークを確認して、もう一度お試しください。";

const NETWORK_PATTERN = /failed to fetch|networkerror|load failed|fetch failed|network request failed|econnrefused|enotfound|etimedout/i;
// Next hides server errors in production builds behind this text (and a digest)
const MASKED_PATTERN = /an error occurred in the server components render|specific message is omitted in production/i;
const NON_ASCII = /[^\u0000-\u007f]/;

function rawMessage( e: unknown ): string {

    if( e instanceof Error ) return e.message;
    if( typeof e === "string" ) return e;
    if( e && typeof e === "object" && "message" in e && typeof ( e as { message: unknown } ).message === "string" ) return ( e as { message: string } ).message;
    return "";

}

export function errorText( e: unknown, fallback: string = DEFAULT_ERROR_TEXT ): string {

    const message = rawMessage( e ).replace( /^(?:[A-Za-z]*Error:\s*)+/, "" ).trim();

    if( !message ) return fallback;
    if( MASKED_PATTERN.test( message ) ) return fallback;
    if( NETWORK_PATTERN.test( message ) ) return NETWORK_ERROR_TEXT;
    if( !NON_ASCII.test( message ) ) return fallback;

    return message;

}
