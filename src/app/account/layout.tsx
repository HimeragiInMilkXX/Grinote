import AppMenuMount from "@/components/navigation/app-menu-mount";
import GoalNoticeWatcher from "@/components/timer/goal-notice-watcher";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";

export default async function AccountLayout( { children }: LayoutProps<"/account"> ) {

	await redirectIfNotAuthenticated( "/login" );

	return (
		<main className="mx-auto w-full max-w-2xl px-4 py-6 md:py-10">
			{children}
			<AppMenuMount/>
			<GoalNoticeWatcher/>
		</main>
	);
}
