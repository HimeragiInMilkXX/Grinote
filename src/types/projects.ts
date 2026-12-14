type Project = {

    /** yyyy-MM-dd */
    achieve_date_goal: string;
    /** palette key (src/lib/projects/colors.ts) */
    color: import("@/lib/projects/colors").ProjectColor;
    created_at: Date;
    /** when a project page was last opened (MVP 8.6, orders the project list) */
    last_opened_at?: string | null;
    daily_time_goal: string;
    description: string;
    final_goal: string;
    id: string;
    name: string;
    streak: number;
    user_id: string;
    /** ISO weekdays, 1 = Mon ... 7 = Sun (see src/lib/projects/work-days.ts) */
    work_days: number[];
    tutorial_progress: [ boolean, boolean, boolean, boolean, boolean ]

    status: import("@/lib/phases/types").ProjectStatus;
    roadmap_version: number;
    expansion_prompts?: unknown;
    activeCharacter: import("@/lib/character/roster").ProjectCharacter;
    roster: import("@/lib/character/roster").ProjectCharacter[];

}
