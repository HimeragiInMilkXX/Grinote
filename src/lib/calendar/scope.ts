import type { PhaseOption } from "@/lib/phases/roadmap";

export function resolveCalendarScope(
    projects: readonly { id: string }[],
    phases: readonly PhaseOption[],
    requestedProject: unknown,
    requestedPhase: unknown,
) {
    const projectId = projects.find(project => project.id === requestedProject)?.id ?? null;
    const phase = projectId ? phases.find(option => option.id === requestedPhase) ?? null : null;
    return { projectId, phase };
}
