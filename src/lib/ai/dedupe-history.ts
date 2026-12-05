import type { UIMessage } from "ai";

type Part = UIMessage["parts"][number];

/** Two parts are the same step: same type and the same tool call / text. */
const samePart = ( a: Part, b: Part ) => {

    if( a.type !== b.type ) return false;

    if( "toolCallId" in a && "toolCallId" in b ) return a.toolCallId === b.toolCallId;

    if( "text" in a && "text" in b ) return a.text === b.text;

    return true;

}

const isPrefixOf = ( shorter: readonly Part[], longer: readonly Part[] ) =>
    shorter.length > 0 &&
    shorter.length <= longer.length &&
    shorter.every( ( part, i ) => samePart( part, longer[ i ] ) );

/**
 * Before MVP 8.6 a reply after ask_user came back with a new message id, so the
 * client kept the old assistant message and appended a copy that starts with all
 * of its parts. Drops such an earlier message so saved chats show every step once.
 */
export function dedupeContinuedMessages<M extends UIMessage>( messages: readonly M[] ): M[] {

    return messages.filter( ( message, i ) => {

        const next = messages[ i + 1 ];

        return !(
            message.role === "assistant" &&
            next?.role === "assistant" &&
            isPrefixOf( message.parts, next.parts )
        );

    } );

}
