import { redirect } from "next/navigation";
import AccountNotices from "@/components/account/account-notices";
import AvatarCard from "@/components/account/avatar-card";
import EmailCard from "@/components/account/email-card";
import LinkedAccountsCard from "@/components/account/linked-accounts-card";
import NotificationCard from "@/components/account/notification-card";
import PasswordCard from "@/components/account/password-card";
import ProfileDetailsCard from "@/components/account/profile-details-card";
import UsernameCard from "@/components/account/username-card";
import LogoutButton from "@/components/auth/logout-button";
import { getAccountView } from "@/lib/account/data";
import { fromProfileDetails } from "@/lib/account/schemas";

const AccountPage = async ( { searchParams }: PageProps<"/account"> ) => {

    const view = await getAccountView();
    if( !view ) redirect( "/login" );

    const params = await searchParams;

    return (

        <div className="flex flex-col gap-4">

            <h2 className="pr-14 text-xl md:pr-0"> アカウント </h2>

            <AccountNotices email={params.email} password={params.password} error={params.error}/>

            <AvatarCard userId={view.userId} avatarUrl={view.profile.avatar_url} name={view.profile.username ?? view.email}/>
            <UsernameCard username={view.profile.username ?? ""} cooldown={view.cooldowns.username}/>
            <EmailCard email={view.email} pendingEmail={view.pendingEmail} confirmed={view.emailConfirmed} cooldown={view.cooldowns.email}/>
            <LinkedAccountsCard providers={view.providers}/>
            <NotificationCard enabled={view.profile.email_notifications} email={view.notificationEmail} emails={view.emails}/>
            <ProfileDetailsCard defaults={fromProfileDetails( view.profile )}/>
            <PasswordCard hasPassword={view.hasPassword} cooldown={view.cooldowns.password}/>

            <div className="flex justify-end pt-2">
                <LogoutButton/>
            </div>

        </div>

    );

};

export default AccountPage;
