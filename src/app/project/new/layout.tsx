import GoalNoticeWatcher from "@/components/timer/goal-notice-watcher";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";

export default async function NewProjectLayout({ children }: LayoutProps<"/project/new">) {

	await redirectIfNotAuthenticated( "/login" );

	return (
		<main className="min-h-dvh w-full">
            {children}
            <GoalNoticeWatcher/>
        </main>
	);
}
