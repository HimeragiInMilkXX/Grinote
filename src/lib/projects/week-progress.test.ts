import { describe, expect, it } from "vitest";
import { buildWeekProgress, completionPercent, requiredCompletions, weekRowText } from "./week-progress";

const nodes = [
    { id: "a", isLoop: false, repetitions_required: null },
    { id: "b", isLoop: true, repetitions_required: 3 },
];

describe( "buildWeekProgress", () => {

    it( "counts the tasks of each day and the cumulative completions of the phase", () => {

        const week = buildWeekProgress( [ "2026-12-21", "2026-12-22", "2026-12-23" ], nodes, [
            { node_id: "a", day: "2026-12-21" },
            { node_id: "b", day: "2026-12-21" },
            { node_id: "b", day: "2026-12-23" },
        ] );

        // a needs 1, b needs 3: 4 completions in total
        expect( week.map( d => d.tasks ) ).toEqual( [ 2, 0, 1 ] );
        expect( week.map( d => d.overall ) ).toEqual( [ 50, 50, 75 ] );

    } );

    it( "never counts a node more than it needs and ignores nodes outside the phase and 単発タスク for the percent", () => {

        const week = buildWeekProgress( [ "2026-12-21" ], nodes, [
            { node_id: "a", day: "2026-12-20" },
            { node_id: "a", day: "2026-12-21" },
            { node_id: "other", day: "2026-12-21" },
            { node_id: null, day: "2026-12-21" },
        ] );

        expect( week[ 0 ].overall ).toBe( 25 );
        expect( week[ 0 ].tasks ).toBe( 3 );

    } );

    it( "has no percent without tasks", () => {

        expect( buildWeekProgress( [ "2026-12-21" ], [], [] )[ 0 ] ).toEqual( { dayKey: "2026-12-21", tasks: 0, overall: null } );

    } );

} );

describe( "requiredCompletions / weekRowText", () => {

    it( "needs the repetitions of a loop and one otherwise", () => {

        expect( requiredCompletions( nodes[ 0 ] ) ).toBe( 1 );
        expect( requiredCompletions( nodes[ 1 ] ) ).toBe( 3 );
        expect( requiredCompletions( { id: "c", isLoop: true, repetitions_required: null } ) ).toBe( 1 );

    } );

    it( "writes the row text", () => {

        expect( weekRowText( { tasks: 1, overall: 10 } ) ).toBe( "1タスク・全体10%" );
        expect( weekRowText( { tasks: 0, overall: null } ) ).toBe( "0タスク" );

    } );

} );

describe( "completionPercent", () => {

    it( "counts a repeating task by its repetitions and ignores other nodes", () => {
        expect( completionPercent( nodes, [] ) ).toBe( 0 );
        expect( completionPercent( nodes, [ "a" ] ) ).toBe( 25 );
        expect( completionPercent( nodes, [ "a", "b", "x", null ] ) ).toBe( 50 );
    } );

    it( "never counts a node more than it needs and is null for an empty phase", () => {
        expect( completionPercent( nodes, [ "a", "a", "b", "b", "b", "b" ] ) ).toBe( 100 );
        expect( completionPercent( [], [ "a" ] ) ).toBeNull();
    } );

} );
