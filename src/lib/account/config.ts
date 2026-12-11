/** Every number of the account system (docs/account-system.md). Keep in step with the migration CHECKs. */
export const ACCOUNT_CONFIG = {

    usernameMin: 3,
    usernameMax: 20,
    bioMax: 200,
    genderCustomMax: 30,
    /** Self-declared identity (free text, optional). Keep in step with `profile_self_identity_length`. */
    identityMax: 30,

    /** Avatar bucket limits (same as the `avatars` bucket). */
    avatarMaxBytes: 2 * 1024 * 1024,
    avatarTypes: [ "image/jpeg", "image/png", "image/webp", "image/gif" ] as readonly string[],

    /** Cooldowns. Username: one calendar month (= Postgres `interval '1 month'`), the others 7 days. */
    cooldowns: {
        username: { months: 1 },
        email: { days: 7 },
        password: { days: 7 },
    },

    /** Earliest birthday accepted. */
    birthdayMin: "1900-01-01",

    /** Days and times are shown in Tokyo time (like the rest of the app). */
    timezone: "Asia/Tokyo",

} as const;

export const AVATAR_BUCKET = "avatars";

/** Google and X are the OAuth providers. `twitter` is the legacy OAuth 1.0a name of X. */
export const OAUTH_PROVIDERS = [ "google", "x" ] as const;
export type OAuthProvider = ( typeof OAUTH_PROVIDERS )[ number ];

export const PROVIDER_LABELS: Record<OAuthProvider | "email", string> = {
    email: "メール",
    google: "Google",
    x: "X",
};
