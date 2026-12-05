import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import { dedupeContinuedMessages } from "./dedupe-history";

const user = ( id: string, text: string ): UIMessage => ( { id, role: "user", parts: [ { type: "text", text } ] } );

const ask = { type: "tool-ask_user", toolCallId: "c1", state: "output-available", input: {}, output: {} } as unknown as UIMessage["parts"][number];

describe( "dedupeContinuedMessages", () => {

    it( "drops an assistant message that the next one continues", () => {

        const first: UIMessage = { id: "a1", role: "assistant", parts: [ { type: "reasoning", text: "hmm" }, ask ] };
        const copy: UIMessage = { id: "a2", role: "assistant", parts: [ { type: "reasoning", text: "hmm" }, ask, { type: "text", text: "done" } ] };

        expect( dedupeContinuedMessages( [ user( "u1", "hi" ), first, copy ] ).map( m => m.id ) ).toEqual( [ "u1", "a2" ] );

    } );

    it( "keeps unrelated assistant messages", () => {

        const a: UIMessage = { id: "a1", role: "assistant", parts: [ { type: "text", text: "one" } ] };
        const b: UIMessage = { id: "a2", role: "assistant", parts: [ { type: "text", text: "two" } ] };

        expect( dedupeContinuedMessages( [ a, b ] ).map( m => m.id ) ).toEqual( [ "a1", "a2" ] );

    } );

    it( "keeps assistant messages separated by a user turn", () => {

        const a: UIMessage = { id: "a1", role: "assistant", parts: [ { type: "text", text: "same" } ] };
        const b: UIMessage = { id: "a2", role: "assistant", parts: [ { type: "text", text: "same" } ] };

        expect( dedupeContinuedMessages( [ a, user( "u1", "x" ), b ] ) ).toHaveLength( 3 );

    } );

} );
