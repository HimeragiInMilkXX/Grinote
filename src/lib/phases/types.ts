export type ProjectStatus = "active" | "paused" | "completed" | "archived";
export type PhaseStatus = "upcoming" | "active" | "completed" | "skipped";
export type PhaseOutcome = "advance" | "consolidate" | "redirect" | "complete_project";

export interface PhaseDraft {
    title: string;
    description: string;
    objective: string;
    completion_criteria: string;
}

export interface ProjectPhase extends PhaseDraft {
    id: string;
    project_id: string;
    user_id: string;
    position: number;
    status: PhaseStatus;
    origin: "initial" | "manual" | "ai" | "consolidation";
    review_ready_at: string | null;
    review_dismissed_at: string | null;
    activated_at: string | null;
    closed_at: string | null;
    close_outcome: PhaseOutcome | null;
    reflection: Record<string, unknown>;
    summary: Record<string, unknown> | null;
    summary_status: "none" | "pending" | "ready" | "failed";
    created_at: string;
    updated_at: string;
}

export type RoadmapOperation =
    | { kind: "add"; draft: PhaseDraft }
    | { kind: "edit"; phaseId: string; draft: Partial<PhaseDraft> }
    | { kind: "delete"; phaseId: string }
    | { kind: "skip"; phaseId: string }
    | { kind: "move"; phaseId: string; direction: -1 | 1 }
    | { kind: "restore"; phaseId: string };

export interface RoadmapWriteResult {
    roadmap_version: number;
    phase_id: string | null;
    active_phase_id?: string | null;
}
