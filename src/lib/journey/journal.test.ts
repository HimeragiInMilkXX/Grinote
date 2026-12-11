import { describe, expect, it } from "vitest";
import type { ClarificationEntry } from "./prompt";
import { asClarifications, modelRoundsOf, pendingQuestionsOf, recoveredStatus, settledClarifications, settlePendingClarifications } from "./journal";

const entries = [
    { round: 1, question: "何ページ？", answer: "10ページ", skipped: false },
    { round: 2, question: "どこで止まった？", answer: "", skipped: false },
    { round: 2, question: "何分休んだ？", answer: "", skipped: false },
];

describe( "clarifications", () => {

    it( "parses stored jsonb and drops broken entries", () => {
        expect( asClarifications( [ { round: "2", question: "q", answer: 3 }, { question: "" }, null, "x" ] ) )
            .toEqual( [ { round: 2, question: "q", answer: "", skipped: false } ] );
        expect( asClarifications( null ) ).toEqual( [] );
    });

    it( "lists the pending questions of the latest round only while clarifying", () => {
        expect( pendingQuestionsOf( "needs_clarification", entries, 2 ) ).toEqual( [ "どこで止まった？", "何分休んだ？" ] );
        expect( pendingQuestionsOf( "analyzed", entries, 2 ) ).toEqual( [] );
    });

    it( "fills answers in order or marks the round skipped", () => {
        const answered = settlePendingClarifications( entries, 2, [ "3ページ目", "5分" ] );
        expect( answered.map( c => c.answer ) ).toEqual( [ "10ページ", "3ページ目", "5分" ] );
        const skipped = settlePendingClarifications( entries, 2, null );
        expect( skipped.map( c => c.skipped ) ).toEqual( [ false, true, true ] );
        expect( settledClarifications( skipped ) ).toHaveLength( 3 );
        expect( settledClarifications( entries ) ).toHaveLength( 1 );
    });

});

describe( "recoveredStatus", () => {

    const now = new Date( "2026-11-24T10:00:00Z" );

    it( "recovers only stale analyzing journals", () => {
        expect( recoveredStatus( { analysis_status: "analyzing", analysis: {}, ai_score: 70, updated_at: "2026-11-24T09:50:00Z" }, now ) ).toBe( "analyzed" );
        expect( recoveredStatus( { analysis_status: "analyzing", analysis: null, ai_score: null, updated_at: "2026-11-24T09:50:00Z" }, now ) ).toBe( "failed" );
        expect( recoveredStatus( { analysis_status: "analyzing", analysis: null, ai_score: null, updated_at: "2026-11-24T09:58:00Z" }, now ) ).toBeNull();
        expect( recoveredStatus( { analysis_status: "analyzed", analysis: {}, ai_score: 70, updated_at: "2026-11-24T09:00:00Z" }, now ) ).toBeNull();
    });

});

describe( "the app's counter question (MVP 8.9)", () => {

    it( "keeps the topic of a clarification", () => {
        expect( asClarifications( [ { round: 1, question: "q", answer: "a", topic: "counter" }, { round: 2, question: "r", topic: 5 } ] ) )
            .toEqual( [ { round: 1, question: "q", answer: "a", skipped: false, topic: "counter" }, { round: 2, question: "r", answer: "", skipped: false } ] );
    } );

    it( "doesn't count the counter round as one of the model's rounds", () => {
        const entry = ( round: number, topic?: string ): ClarificationEntry => ( { round, question: "q", answer: "", skipped: false, ...( topic ? { topic } : {} ) } );
        expect( modelRoundsOf( 1, [ entry( 1, "counter" ) ] ) ).toBe( 0 );
        expect( modelRoundsOf( 3, [ entry( 1, "counter" ), entry( 2 ), entry( 3 ) ] ) ).toBe( 2 );
        expect( modelRoundsOf( 2, [ entry( 1 ) ] ) ).toBe( 2 );
        expect( modelRoundsOf( 0, [] ) ).toBe( 0 );
    } );

    it( "asks the counter question as the pending one of its round", () => {
        const counter = { round: 1, question: "カウンターの値（4）は何を数えたものですか？", answer: "", skipped: false, topic: "counter" };
        expect( pendingQuestionsOf( "needs_clarification", [ counter ], 1 ) ).toEqual( [ counter.question ] );
    } );

} );
