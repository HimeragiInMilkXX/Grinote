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

	return (
		<main className="relative h-dvh w-full overflow-hidden">
			<ProjectNavigation projectId={projectId}/>
			<ProjectOpenedTracker projectId={projectId}/>
			<MiniToolsProvider projectId={projectId}>
				{children}
			</MiniToolsProvider>
			<AppMenuMount/>
			<GoalNoticeWatcher/>
			{ TUTORIAL_ENABLED && <ProjectTutorialPanel className="absolute right-0 top-14 m-6 w-[20vw] z-10" project_id={projectId} tutorial_progress={project.tutorial_progress}/> }

			<ChatProvider models={getAvailableModels()} >

				<AssistantDrawer>
					<Chat project_id={projectId} />
				</AssistantDrawer>

			</ChatProvider>
		</main>
	);
}