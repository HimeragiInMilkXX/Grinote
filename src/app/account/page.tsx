import { redirect } from "next/navigation";
import AccountNotices from "@/components/account/account-notices";
import AvatarCard from "@/components/account/avatar-card";
import EmailCard from "@/components/account/email-card";
import LinkedAccountsCard from "@/components/account/linked-accounts-card";
import NotificationCard from "@/components/account/notification-card";
import PasswordCard from "@/components/account/password-card";
import ProfileDetailsCard from "@/components/account/profile-details-card";
import UsernameCard from "@/components/account/username-card";
import { GlobalTitle } from "@/components/layout/global-shell";
import { getAccountView } from "@/lib/account/data";
import { fromProfileDetails } from "@/lib/account/schemas";

const AccountPage = async ( { searchParams }: PageProps<"/account"> ) => {

    const view = await getAccountView();
    if( !view ) redirect( "/login" );

    const params = await searchParams;

    return (

        <>

            <header className="flex flex-col gap-1">
                <GlobalTitle> アカウント </GlobalTitle>
                <AccountNotices email={params.email} password={params.password} error={params.error}/>
            </header>

            {/* Figma `Layout / AccountSettings`: two columns from 1024px, filling what is left of the window (no page scroll at 1920×1080); the profile panel scrolls inside itself */}
            <div className="mt-[clamp(0.75rem,2.3vh,2rem)] grid gap-[clamp(0.75rem,1.25vw,1.5rem)] lg:min-h-[52rem] lg:flex-1 lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)]">

                <div className="flex min-h-0 flex-col gap-[clamp(0.75rem,1.25vw,1.5rem)]">
                    <EmailCard emails={view.emails} pendingEmail={view.pendingEmail} confirmed={view.emailConfirmed} cooldown={view.cooldowns.email}/>
                    <LinkedAccountsCard providers={view.providers} className="lg:flex-1"/>
                    <NotificationCard enabled={view.profile.email_notifications} email={view.notificationEmail} emails={view.emails}/>
                    <PasswordCard hasPassword={view.hasPassword} cooldown={view.cooldowns.password}/>
                </div>

                <div className="flex min-h-0 flex-col gap-[clamp(0.75rem,1.25vw,1.5rem)]">
                    <div className="grid gap-[clamp(0.75rem,1.25vw,1.5rem)] sm:grid-cols-2">
                        <AvatarCard userId={view.userId} avatarUrl={view.profile.avatar_url} name={view.profile.username ?? view.email}/>
                        <UsernameCard username={view.profile.username ?? ""} cooldown={view.cooldowns.username}/>
                    </div>
                    <ProfileDetailsCard defaults={fromProfileDetails( view.profile )} className="lg:flex-1"/>
                </div>

            </div>

        </>

    );

};

export default AccountPage;
