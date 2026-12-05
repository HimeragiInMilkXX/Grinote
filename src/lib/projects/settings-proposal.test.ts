import { describe, expect, it } from "vitest";
import { checkSettingsProposal, mergeSettingsProposal } from "./settings-proposal";
import type { ProjectSettingsSource } from "./settings";

const NOW = new Date( 2026, 11, 5, 12 ); // 2026-12-05

const saved: ProjectSettingsSource = {
    name: "Piano",
    description: "Play a song",
    achieve_date_goal: "2027-01-31",
    daily_time_goal: "00:30:00",
    work_days: [ 1, 3, 5 ],
    character_given_name: "Pochi",
    character_name_changed_at: null,
    color: "teal",
};

describe( "mergeSettingsProposal", () => {

    it( "applies only the chosen fields", () => {
        const merged = mergeSettingsProposal( saved, { achieve_date_goal: "2027-03-01", daily_time_goal_minutes: 90 }, [ "daily_time_goal" ] );
        expect( merged.achieve_date_goal ).toBe( "2027-01-31" );
        expect( merged.daily_time_goal ).toEqual( { hours: 1, minutes: 30, seconds: 0 } );
        expect( merged.character_given_name ).toBe( "Pochi" );
    });

});

describe( "checkSettingsProposal", () => {

    it( "returns the real changes with readable values", () => {
        const res = checkSettingsProposal( saved, { achieve_date_goal: "2027-03-01", daily_time_goal_minutes: 45, work_days: [ 6, 1 ], name: "Piano" }, NOW );
        expect( res.ok ).toBe( true );
        if( !res.ok ) return;
        expect( res.proposal ).toEqual( { achieve_date_goal: "2027-03-01", daily_time_goal_minutes: 45, work_days: [ 1, 6 ] } );
        expect( res.changes.map( c => [ c.field, c.before, c.after ] ) ).toEqual( [
            [ "achieve_date_goal", "2027-01-31", "2027-03-01" ],
            [ "daily_time_goal", "30分", "45分" ],
            [ "work_days", "月・水・金", "月・土" ],
        ] );
    });

    it( "rejects a past target date and a too small daily goal", () => {
        const res = checkSettingsProposal( saved, { achieve_date_goal: "2026-12-01", daily_time_goal_minutes: 1 }, NOW );
        expect( res.ok ).toBe( false );
        if( res.ok ) return;
        expect( res.problems ).toHaveLength( 2 );
    });

    it( "rejects a proposal that changes nothing", () => {
        expect( checkSettingsProposal( saved, { daily_time_goal_minutes: 30 }, NOW ).ok ).toBe( false );
        expect( checkSettingsProposal( saved, {}, NOW ).ok ).toBe( false );
    });

});
