import { redirect } from "next/navigation";
import ResetPasswordForm from "@/components/auth/reset-password-form";
import { getCurrentUser, getPasswordCooldown } from "@/lib/account/data";

/** Reached from the reset email (/auth/confirm signs the user in first). */
const ResetPasswordPage = async () => {

    const user = await getCurrentUser();
    if( !user ) redirect( "/forgot-password" );

    const cooldown = await getPasswordCooldown();

    return <ResetPasswordForm lockedUntil={cooldown.allowed ? null : cooldown.nextAt}/>;

};

export default ResetPasswordPage;
