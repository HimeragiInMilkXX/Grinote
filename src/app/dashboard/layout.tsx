import AppMenuMount from "@/components/navigation/app-menu-mount";
import GoalNoticeWatcher from "@/components/timer/goal-notice-watcher";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {

	await redirectIfNotAuthenticated( "/login" );

	return (
		<main className="flex items-center justify-center h-screen relative">
			{children}
			<AppMenuMount/>
			<GoalNoticeWatcher/>
		</main>
	);
}