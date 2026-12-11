import { describe, expect, it } from "vitest";
import { goalNoticeKey, reachedGoals } from "./goal-notice";

const MIN = 60_000;

describe( "reachedGoals", () => {

    const base = { liveFocusMs: 0, taskGoalMs: 30 * MIN, dailyGoalMs: 60 * MIN, todayOtherFocusMs: 0 };

    it( "nothing before a goal is reached", () => {

        expect( reachedGoals( { ...base, liveFocusMs: 10 * MIN } ) ).toEqual( { task: false, day: false } );

    } );

    it( "task goal at its time limit", () => {

        expect( reachedGoals( { ...base, liveFocusMs: 30 * MIN } ).task ).toBe( true );
        expect( reachedGoals( { ...base, liveFocusMs: 30 * MIN - 1 } ).task ).toBe( false );

    } );

    it( "daily goal counts today's other focus plus the live one", () => {

        expect( reachedGoals( { ...base, todayOtherFocusMs: 40 * MIN, liveFocusMs: 20 * MIN } ).day ).toBe( true );
        expect( reachedGoals( { ...base, todayOtherFocusMs: 40 * MIN, liveFocusMs: 19 * MIN } ).day ).toBe( false );

    } );

    it( "a daily goal already reached before this task started is not news", () => {

        expect( reachedGoals( { ...base, todayOtherFocusMs: 70 * MIN, liveFocusMs: 5 * MIN } ).day ).toBe( false );

    } );

    it( "0 means no goal", () => {

        expect( reachedGoals( { liveFocusMs: 999 * MIN, taskGoalMs: 0, dailyGoalMs: 0, todayOtherFocusMs: 0 } ) ).toEqual( { task: false, day: false } );

    } );

    it( "keeps the key the on-air page used before", () => {

        expect( goalNoticeKey( 12, "task" ) ).toBe( "grinote:goal-notified:12:task" );
        expect( goalNoticeKey( 12, "day" ) ).toBe( "grinote:goal-notified:12:day" );

    } );

} );
