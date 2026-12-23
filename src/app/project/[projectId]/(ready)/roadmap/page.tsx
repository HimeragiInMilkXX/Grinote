import { projectBlockedMessage } from "@/lib/phases/lifecycle";
import { PhaseContext } from "@/components/project/roadmap/phase-context";
import { RoadmapBoard } from "@/components/project/roadmap/roadmap-board";
import { loadRoadmap } from "@/lib/phases/data";
import { phaseAdditionEligible } from "@/lib/phases/expansion";
import { requestedPhase } from "@/lib/phases/viewed";
import { resolveViewedPhase } from "@/lib/phases/roadmap";
import { createClient } from "@/utils/supabase/server";

export default async function RoadmapPage( { params, searchParams }: PageProps<"/project/[projectId]/roadmap"> ) {

    const [ { projectId }, query ] = await Promise.all( [ params, searchParams ] );
    const roadmap = await loadRoadmap( await createClient(), projectId );
    const viewed = resolveViewedPhase( roadmap.phases, await requestedPhase( projectId, query.phase ) );

    return (
        <>
            <PhaseContext page="roadmap" phaseId={viewed?.id}/>
            <RoadmapBoard
                projectId={projectId}
                dream={roadmap.final_goal}
                blockedMessage={roadmap.status !== "active" ? projectBlockedMessage[ roadmap.status ] : null}
                phases={roadmap.phases}
                viewedId={viewed?.id}
                version={roadmap.roadmap_version}
                editable={roadmap.status === "active"}
                canAdd={phaseAdditionEligible( roadmap.phases )}
            />
        </>
    );

}
