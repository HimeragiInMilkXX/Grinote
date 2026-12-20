import { redirect } from "next/navigation";
import PageShell from "@/components/layout/page-shell";
import { RoadmapCounselling } from "@/components/project/roadmap/roadmap-counselling";
import { ProjectResume } from "@/components/project/roadmap/project-resume";
import { getAvailableModels } from "@/lib/ai/provider";
import { loadRoadmap } from "@/lib/phases/data";
import { getProject } from "@/lib/projects";
import { projectBlockedMessage } from "@/lib/phases/lifecycle";
import { createClient } from "@/utils/supabase/server";

const modes = ["add", "edit", "plan"] as const;

export default async function RoadmapCounsellingPage({ params, searchParams }: PageProps<"/project/[projectId]/roadmap-counselling">) {
    const [{ projectId }, query] = await Promise.all([params, searchParams]);
    const [roadmap, project] = await Promise.all([loadRoadmap(await createClient(), projectId), getProject(projectId)]);
    const empty = roadmap.phases.length === 0;

    // A paused / completed project with an empty roadmap can't reach settings: offer the resume button here.
    if (roadmap.status !== "active" && empty) {
        return (
            <PageShell size="md" className="pt-16">
                <h1 className="text-xl font-semibold">ロードマップ相談</h1>
                <p className="rounded-xl border bg-muted p-3 text-sm">{projectBlockedMessage[roadmap.status]}</p>
                <ProjectResume projectId={projectId} version={roadmap.roadmap_version}/>
            </PageShell>
        );
    }
    // With a roadmap only the existing roadmap page is the home for changes.
    if (!empty && roadmap.status !== "active") redirect(`/project/${projectId}/roadmap`);

    const requested = typeof query.mode === "string" ? query.mode : undefined;
    const mode = empty ? "setup" : modes.find(item => item === requested) ?? "plan";
    return <RoadmapCounselling models={getAvailableModels()} projectId={projectId} projectName={project.name} dream={roadmap.final_goal} mode={mode} version={roadmap.roadmap_version}/>;
}
