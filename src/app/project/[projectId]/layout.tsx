import AssistantDrawer from "@/components/assistant/assistant-drawer";
import { Chat } from "@/components/assistant/chat";
import AppMenuMount from "@/components/navigation/app-menu-mount";
import GoalNoticeWatcher from "@/components/timer/goal-notice-watcher";
import MiniToolsProvider from "@/components/mini-tools/mini-tools-provider";
import ProjectNavigation from "@/components/navigation/project-navigation";
import ProjectTutorialPanel from "@/components/tutorial/project/project-tutorial-panel";
import { TUTORIAL_ENABLED } from "@/lib/tutorial/config";
import { getAvailableModels } from "@/lib/ai/provider";
import { getProject } from "@/lib/projects";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";
import { redirect } from "next/navigation";
import { ChatProvider } from "@/providers/chat-provider";
import { errorMessage } from "@/utils/utils";
import ProjectOpenedTracker from "@/components/project/project-opened-tracker";
import { ActivationExpansionInvitation } from "@/components/project/roadmap/phase-expansion";
import { readPhaseExpansionState } from "@/lib/phases/expansion";
import { PhaseSelector } from "@/components/project/roadmap/phase-selector";
import { loadPhaseOptions } from "@/lib/phases/data";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { phaseCookieName } from "@/lib/phases/roadmap";
import AssistantDrawerHost from "@/components/assistant/assistant-drawer-host";

export default async function ProjectPageLayout({ children, params }: LayoutProps<"/project/[projectId]">) {

	await redirectIfNotAuthenticated( "/login" );

	const { projectId } = await params;

	let project: Project;
	try {

		project = await getProject( projectId );

	} catch( e ) {

		console.error( errorMessage( e ) );
		redirect("/dashboard")

	}

	const phases = await loadPhaseOptions(await createClient(), projectId);
	const ready = phases.length > 0;
	const initialPhase = (await cookies()).get(phaseCookieName(projectId))?.value;

	const expansion = readPhaseExpansionState(project.expansion_prompts, phases);
	return (
		<main className="relative h-dvh w-full overflow-hidden">
			<ChatProvider models={getAvailableModels()} >
				{ready && <ProjectNavigation projectId={projectId} roadmapNotice={project.status === "active" && (Boolean(expansion.offer && !expansion.offer.opened) || phases.some(phase => phase.status === "active" && phase.review_ready_at && !phase.review_dismissed_at))}/>}
				<ProjectOpenedTracker projectId={projectId}/>
				<MiniToolsProvider projectId={projectId}>
					{children}
				</MiniToolsProvider>
				<AppMenuMount/>
				{ready && <PhaseSelector projectId={projectId} phases={phases} initialPhaseId={initialPhase}/>}
				<GoalNoticeWatcher/>
				{ TUTORIAL_ENABLED && <ProjectTutorialPanel className="absolute right-0 top-14 m-6 w-[20vw] z-10" project_id={projectId} tutorial_progress={project.tutorial_progress}/> }

				{ready && project.status === "active" && <ActivationExpansionInvitation projectId={projectId} state={expansion}/>}
				<AssistantDrawerHost>
					<AssistantDrawer>
						<Chat project_id={projectId} project_name={project.name} variant="drawer" />
					</AssistantDrawer>
				</AssistantDrawerHost>
			</ChatProvider>
		</main>
	);
}
