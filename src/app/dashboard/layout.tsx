import GlobalShell from "@/components/layout/global-shell";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {

	await redirectIfNotAuthenticated( "/login" );

	// the list column ends at the same margin as the top (Figma 61px); from 1024px the page fits the window and the list scrolls inside
	return <GlobalShell side="left" className="pb-[clamp(1rem,5.6vh,4rem)] lg:h-dvh lg:overflow-hidden">{children}</GlobalShell>;
}
