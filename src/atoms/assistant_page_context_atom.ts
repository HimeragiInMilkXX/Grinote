import { atom } from "jotai";

/** What the user is looking at, sent to the assistant so "this memo" / "this task" resolve. */
export type AssistantPageContext = {
    page: "materials" | "onair" | "tree" | "schedule" | "roadmap" | "journey" | "phase_review" | "roadmap_counselling" | "other",
    material_id?: number,
    node_id?: string,
    viewed_phase_id?: string,
    phase_count?: number,
    /** on-air page: the running 単発タスク (it has no node id) */
    spontaneous?: { task_name: string, description?: string },
    /** schedule page: the day the user has open ("YYYY-MM-DD") */
    day?: string,
};

export const assistantPageContextAtom = atom<AssistantPageContext>( { page: "other" } );
