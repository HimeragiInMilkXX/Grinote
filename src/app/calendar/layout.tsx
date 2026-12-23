import GlobalShell from "@/components/layout/global-shell";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";

export default async function CalendarLayout( { children }: LayoutProps<"/calendar"> ) {

	await redirectIfNotAuthenticated( "/login" );

	return <GlobalShell side="right">{children}</GlobalShell>;
}
