/** Row of `public.profile`. */
export type ProfileRow = {
    user_id: string;
    introduction_done: boolean;
    username: string | null;
    username_changed_at: string | null;
    avatar_url: string | null;
    avatar_path: string | null;
    gender: "male" | "female" | "custom" | null;
    gender_custom: string | null;
    bio: string | null;
    self_identity: string | null;
    birthday: string | null;
    notification_email: string | null;
    email_notifications: boolean;
    created_at: string;
    updated_at: string;
};

/** Row of `public.account_security` (written by triggers only). */
export type AccountSecurityRow = {
    user_id: string;
    password_changed_at: string | null;
    email_changed_at: string | null;
};

/** What the app menu shows. */
export type ProfileSummary = {
    username: string | null;
    avatarUrl: string | null;
    email: string | null;
};
