import { redirect } from "next/navigation";
import VerifyPanel from "@/components/auth/verify-panel";
import { getCurrentUser } from "@/lib/account/data";
import { isVerifiedUser } from "@/lib/account/rules";

/** Held here until the email is confirmed or Google / X is linked. */
const VerifyPage = async ( { searchParams }: PageProps<"/verify"> ) => {

    const user = await getCurrentUser();
    if( !user ) redirect( "/login" );
    if( isVerifiedUser( user ) ) redirect( "/dashboard" );

    const { error } = await searchParams;

    return <VerifyPanel email={user.email ?? ""} error={error}/>;

};

export default VerifyPage;
