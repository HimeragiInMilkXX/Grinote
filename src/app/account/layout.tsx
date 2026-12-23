import GlobalShell from "@/components/layout/global-shell";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";

export default async function AccountLayout( { children }: LayoutProps<"/account"> ) {

	await redirectIfNotAuthenticated( "/login" );

	return <GlobalShell side="right">{children}</GlobalShell>;
}
