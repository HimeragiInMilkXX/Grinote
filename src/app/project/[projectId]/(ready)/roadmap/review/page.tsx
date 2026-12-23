import Link from "next/link";
import { PhaseContext } from "@/components/project/roadmap/phase-context";
import { PhaseReviewPanel } from "@/components/project/roadmap/phase-review-panel";
import { ProjectScene } from "@/components/layout/trapezium-panel";
import AppBackground from "@/components/layout/app-background";
import { loadRoadmap } from "@/lib/phases/data";
import { phaseHref } from "@/lib/phases/roadmap";
import { remainingRuns } from "@/lib/phases/usage";
import { createClient } from "@/utils/supabase/server";

export default async function PhaseReviewPage( { params, searchParams }: PageProps<"/project/[projectId]/roadmap/review"> ) {

    const [ { projectId }, query ] = await Promise.all( [ params, searchParams ] );
    const supabase = await createClient();
    const [ roadmap, judgeRemaining ] = await Promise.all( [
        loadRoadmap( supabase, projectId ),
        remainingRuns( supabase, projectId, "judge" ),
    ] );
    const active = roadmap.phases.find( phase => phase.status === "active" );
    const upcoming = roadmap.phases.filter( phase => phase.status === "upcoming" );

    if( !active || roadmap.status !== "active" ) {
        return (
            <ProjectScene>
                <AppBackground layers={1} watermarks={[ { text: "REPORT REPORT", left: "20.2%", top: "51.5%" } ]}/>
                <div className="absolute inset-0 flex flex-col items-end justify-center gap-6 pr-[8vw] text-right">
                    <h1 className="text-[clamp(1.75rem,2.5vw,3rem)] font-medium text-white">フェーズを振り返る</h1>
                    <p className="text-base text-white/80">振り返りを始められるフェーズはありません</p>
                    <Link
                        href={phaseHref( projectId, "roadmap" )}
                        className="inline-flex h-14 items-center justify-center bg-dark px-8 text-lg font-medium text-white transition-colors hover:bg-deep"
                    >
                        ロードマップへ戻る
                    </Link>
                </div>
            </ProjectScene>
        );
    }

    return (
        <>
            <PhaseContext page="phase_review" phaseId={active.id}/>
            <PhaseReviewPanel
                key={active.id}
                projectId={projectId}
                phase={active}
                upcoming={upcoming}
                completeRequested={query.outcome === "complete_project"}
                version={roadmap.roadmap_version}
                initialJudgeRemaining={judgeRemaining}
            />
        </>
    );

}
