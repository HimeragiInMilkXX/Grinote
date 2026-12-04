import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/account/data";

/** For the login / signup pages: a signed-in user goes on (the app guard sends them to /verify or /welcome if needed). */
export async function redirectIfAuthenticated( path = "/dashboard" ) {

    const user = await getCurrentUser();

    if( user ) {
        redirect( path );
    }

}
