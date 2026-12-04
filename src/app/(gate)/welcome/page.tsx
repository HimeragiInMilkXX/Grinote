import { redirect } from "next/navigation";
import WelcomeForm from "@/components/auth/welcome-form";
import { getCurrentProfile, getCurrentUser } from "@/lib/account/data";
import { accountGate, suggestUsername } from "@/lib/account/rules";

/** First username (OAuth sign-ups and accounts from before usernames). */
const WelcomePage = async () => {

    const [ user, profile ] = await Promise.all( [ getCurrentUser(), getCurrentProfile() ] );

    switch( accountGate( user, profile?.username ) ) {
        case "login": redirect( "/login" );
        case "verify": redirect( "/verify" );
        case "ok": redirect( "/dashboard" );
        case "welcome": break;
    }

    return <WelcomeForm suggestion={suggestUsername( user?.user_metadata ) ?? ""}/>;

};

export default WelcomePage;
