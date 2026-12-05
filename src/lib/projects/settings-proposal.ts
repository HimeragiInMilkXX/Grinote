import { buildSettingsPatch, projectToSettingsInput, type ProjectSettingsInput, type ProjectSettingsSource, type SettingsField } from "./settings";
import { normalizeWorkDays, workDayNames } from "./work-days";
import { intervalToSeconds } from "@/utils/utils";

/**
 * Settings the assistant may propose (propose_project_settings). The user ticks fields on the
 * review card and only those are applied, through the same rules as the settings page
 * (buildSettingsPatch). Color and the character name are never proposed.
 */
export const SETTINGS_PROPOSAL_FIELDS = [ "achieve_date_goal", "daily_time_goal", "work_days", "name", "description" ] as const;
export type SettingsProposalField = typeof SETTINGS_PROPOSAL_FIELDS[ number ];

export const SETTINGS_PROPOSAL_LABELS: Record<SettingsProposalField, string> = {
    achieve_date_goal: "目標達成日",
    daily_time_goal: "1日の目標時間",
    work_days: "作業する曜日",
    name: "プロジェクト名",
    description: "説明",
};

export type SettingsProposal = Partial<{
    achieve_date_goal: string;
    daily_time_goal_minutes: number;
    work_days: number[];
    name: string;
    description: string;
}>;

export type SettingsProposalChange = { field: SettingsProposalField; label: string; before: string; after: string };

const minutesToDuration = ( minutes: number ) => ( { hours: Math.floor( minutes / 60 ), minutes: Math.round( minutes ) % 60, seconds: 0 } );

const formatMinutes = ( minutes: number ) => {

    const h = Math.floor( minutes / 60 );
    const m = Math.round( minutes % 60 );
    return h && m ? `${h}時間${m}分` : h ? `${h}時間` : `${m}分`;

};

const proposedFields = ( proposal: SettingsProposal ): SettingsProposalField[] => SETTINGS_PROPOSAL_FIELDS.filter( f =>
    f === "daily_time_goal" ? proposal.daily_time_goal_minutes !== undefined : proposal[ f ] !== undefined );

/** The saved settings with the chosen proposed fields applied (all proposed fields when `fields` is omitted). */
export function mergeSettingsProposal( current: ProjectSettingsSource, proposal: SettingsProposal, fields: readonly SettingsProposalField[] = SETTINGS_PROPOSAL_FIELDS ): ProjectSettingsInput {

    const input = projectToSettingsInput( current );
    const use = ( f: SettingsProposalField ) => fields.includes( f );

    if( use( "achieve_date_goal" ) && proposal.achieve_date_goal !== undefined ) input.achieve_date_goal = proposal.achieve_date_goal;
    if( use( "daily_time_goal" ) && proposal.daily_time_goal_minutes !== undefined ) input.daily_time_goal = minutesToDuration( proposal.daily_time_goal_minutes );
    if( use( "work_days" ) && proposal.work_days !== undefined ) input.work_days = proposal.work_days;
    if( use( "name" ) && proposal.name !== undefined ) input.name = proposal.name;
    if( use( "description" ) && proposal.description !== undefined ) input.description = proposal.description;

    return input;

}

export type CheckedSettingsProposal =
    | { ok: true; proposal: SettingsProposal; changes: SettingsProposalChange[] }
    | { ok: false; problems: string[] };

/**
 * Validates a proposal against the saved row. Returns only the fields that really change, with
 * readable before/after values for the review card.
 */
export function checkSettingsProposal( current: ProjectSettingsSource, proposal: SettingsProposal, now: Date = new Date() ): CheckedSettingsProposal {

    const fields = proposedFields( proposal );
    if( fields.length === 0 ) return { ok: false, problems: [ "The proposal contains no settings." ] };

    const result = buildSettingsPatch( current, mergeSettingsProposal( current, proposal ), now );

    if( !result.ok ) {

        const map: Partial<Record<SettingsField, SettingsProposalField>> = { daily_time_goal: "daily_time_goal" };
        return {
            ok: false,
            problems: Object.entries( result.errors ).map( ( [ field, message ] ) => `${ map[ field as SettingsField ] ?? field }: ${message}` ),
        };

    }

    const saved = projectToSettingsInput( current );
    const changed: SettingsProposal = {};
    const changes: SettingsProposalChange[] = [];

    const push = ( field: SettingsProposalField, before: string, after: string ) => changes.push( { field, label: SETTINGS_PROPOSAL_LABELS[ field ], before, after } );

    if( result.patch.achieve_date_goal !== undefined ) {
        changed.achieve_date_goal = result.patch.achieve_date_goal;
        push( "achieve_date_goal", saved.achieve_date_goal || "未設定", result.patch.achieve_date_goal );
    }
    if( result.patch.daily_time_goal !== undefined && proposal.daily_time_goal_minutes !== undefined ) {
        changed.daily_time_goal_minutes = Math.round( proposal.daily_time_goal_minutes );
        push( "daily_time_goal", formatMinutes( intervalToSeconds( saved.daily_time_goal ) / 60 ), formatMinutes( changed.daily_time_goal_minutes ) );
    }
    if( result.patch.work_days !== undefined ) {
        changed.work_days = normalizeWorkDays( result.patch.work_days );
        push( "work_days", workDayNames( saved.work_days, "ja" ).join( "・" ) || "未設定", workDayNames( changed.work_days, "ja" ).join( "・" ) );
    }
    if( result.patch.name !== undefined ) {
        changed.name = result.patch.name;
        push( "name", saved.name, result.patch.name );
    }
    if( result.patch.description !== undefined ) {
        changed.description = result.patch.description;
        push( "description", saved.description || "（なし）", result.patch.description || "（なし）" );
    }

    if( changes.length === 0 ) return { ok: false, problems: [ "Every proposed value is already the saved value; nothing would change." ] };

    return { ok: true, proposal: changed, changes };

}
