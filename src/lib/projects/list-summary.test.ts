import { describe, expect, it } from "vitest";
import { countWorkedTasks, progressPercent, todayStatus } from "./list-summary";

const node = ( phase: string | null, done: boolean ) => ( { phase_id: phase, isAction: true, isRoot: false, isCompleted: done, isLoop: false, repetitions_required: null, repetitions_completed: null } );

describe( "progressPercent", () => {

    it( "counts only the active phase", () => {

        const nodes = [ node( "p1", true ), node( "p1", false ), node( "p1", false ), node( "p2", true ), node( "p2", true ) ];
        expect( progressPercent( nodes, "p1" ) ).toBe( 33 );
        expect( progressPercent( nodes, "p2" ) ).toBe( 100 );

    } );

    it( "counts every task without an active phase, and is null without tasks", () => {

        expect( progressPercent( [ node( "p1", true ), node( "p2", false ) ], null ) ).toBe( 50 );
        expect( progressPercent( [], "p1" ) ).toBeNull();

    } );

} );

describe( "countWorkedTasks", () => {

    it( "counts a task once however often it was worked on, and every spontaneous task", () => {

        expect( countWorkedTasks( [ { node_id: "a" }, { node_id: "a" }, { node_id: "b" }, { node_id: null }, { node_id: null } ] ) ).toBe( 4 );
        expect( countWorkedTasks( [] ) ).toBe( 0 );

    } );

} );

describe( "todayStatus", () => {

    const today = "2026-12-23";

    it( "is pending while an entry for today or earlier is open", () => {

        expect( todayStatus( [ { scheduled_for: today, done_at: null } ], today ) ).toBe( "pending" );
        expect( todayStatus( [ { scheduled_for: "2026-12-20", done_at: null }, { scheduled_for: today, done_at: "x" } ], today ) ).toBe( "pending" );

    } );

    it( "is done when today's entries are finished, none otherwise", () => {

        expect( todayStatus( [ { scheduled_for: today, done_at: "2026-12-23T01:00:00Z" } ], today ) ).toBe( "done" );
        expect( todayStatus( [], today ) ).toBe( "none" );

    } );

} );
