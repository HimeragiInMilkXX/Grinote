import { tool } from "ai";
import { z } from "zod";
import { getProject } from "@/lib/projects";
import { checkSettingsProposal, type SettingsProposal, type SettingsProposalChange } from "@/lib/projects/settings-proposal";
import { createClient } from "@/utils/supabase/server";

export type ProposeProjectSettingsOutput = {
    status: "draft";
    project_id: string;
    reason: string;
    proposal: SettingsProposal;
    changes: SettingsProposalChange[];
};

export const proposeProjectSettings = tool({
    description:
        "Create a DRAFT change of the project settings for the user to review; nothing is saved until the user ticks fields and applies them on the review card. " +
        "Use it when the target date, the daily time goal or the work days don't fit the remaining work (or the user asks), especially the goal date and daily goal time. " +
        "Call get_project_info first (and get_graph_info / list_schedule / list_journey when the remaining work matters). Include only fields that should change. " +
        "The final goal, color and character can never be changed. Settings can't change while a task is active or its report is pending. " +
        "If it returns an error, fix the arguments and retry once. After success, summarize briefly and stop.",
    inputSchema: z.object({
        project_id: z.string().describe( "The exact active project_id from the system prompt." ),
        reason: z.string().min( 5 ).max( 300 ).describe( "Why these changes help, in the user's language (shown on the card)." ),
        achieve_date_goal: z.string().regex( /^\d{4}-\d{2}-\d{2}$/ ).optional().describe( "New target date YYYY-MM-DD, today or later." ),
        daily_time_goal_minutes: z.number().int().min( 2 ).max( 600 ).optional().describe( "New daily time goal in minutes (2-600), e.g. 90 for 1.5 hours." ),
        work_days: z.array( z.number().int().min( 1 ).max( 7 ) ).min( 1 ).max( 7 ).optional().describe( "New work days as ISO weekdays: 1 = Monday ... 7 = Sunday." ),
        name: z.string().min( 1 ).max( 60 ).optional().describe( "New project name (only when asked)." ),
        description: z.string().max( 2000 ).optional().describe( "New project description (only when asked)." ),
    }),
    execute: async ( { project_id, reason, ...proposal } ): Promise<ProposeProjectSettingsOutput> => {

        const project = await getProject( project_id );

        const supabase = await createClient();
        const { count } = await supabase.from( "records" ).select( "id", { count: "exact", head: true } )
            .eq( "project_id", project_id ).in( "status", [ "active", "paused", "reviewing" ] );
        if( ( count ?? 0 ) > 0 ) throw new Error( "A task is active or its report is pending, so settings can't be changed now. Tell the user to finish (or abandon) the task first; do not retry." );

        const checked = checkSettingsProposal( project, proposal );
        if( !checked.ok ) throw new Error( `Invalid settings proposal:\n- ${checked.problems.join( "\n- " )}` );

        return { status: "draft", project_id, reason, proposal: checked.proposal, changes: checked.changes };

    },
    toModelOutput: ( { output } ) => ( {
        type: "text",
        value: [
            "Settings draft created (not saved):",
            ...output.changes.map( c => `${c.label}: ${c.before} -> ${c.after}` ),
            "The review card is now shown to the user. Summarize briefly and stop; do not create another draft.",
        ].join( "\n" ),
    } ),
});
