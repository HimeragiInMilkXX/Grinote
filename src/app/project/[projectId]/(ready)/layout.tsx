import { redirect } from "next/navigation";
import { loadPhaseOptions } from "@/lib/phases/data";
import { createClient } from "@/utils/supabase/server";

/** Gate: a project without a roadmap can only use the roadmap counselling page. */
export default async function ReadyLayout({ children, params }: LayoutProps<"/project/[projectId]">) {
    const { projectId } = await params;
    const phases = await loadPhaseOptions(await createClient(), projectId);
    if (phases.length === 0) redirect(`/project/${projectId}/roadmap-counselling`);
    return children;
}
