import { getProfileSummary } from "@/lib/account/data";
import AppMenu from "./app-menu";

/** Server wrapper: loads the username / photo for the menu header. */
export default async function AppMenuMount( { className }: { className?: string } ) {

    const profile = await getProfileSummary();
    return <AppMenu profile={profile} className={className}/>;

}
