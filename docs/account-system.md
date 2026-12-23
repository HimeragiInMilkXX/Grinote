# Account system (MVP 8.5)

Sign-in, verification and the `/account` profile. Everything authentication-related is Supabase Auth:
`signUp`, `signInWithPassword`, `resend`, `verifyOtp`, `signInWithOAuth`, `linkIdentity`,
`resetPasswordForEmail`, `updateUser` and Supabase's automatic identity linking. The app adds only
profile data, cooldown stamps and a verification gate.

## Setup (once per Supabase project)

1. **Secret key** (username login and the cross-account email checks need it, server only)
   - Dashboard → Project Settings → API Keys → *Secret keys* → create one (or copy the default `sb_secret_…`).
   - Add it to `.env.local`: `SUPABASE_SECRET_KEY=sb_secret_...` (never `NEXT_PUBLIC_`), then restart `npm run dev`.
2. **Auth settings and email templates**: run `scripts/supabase-auth-config.ps1` with a personal access token
   (https://supabase.com/dashboard/account/tokens):
   ```powershell
   $env:SUPABASE_ACCESS_TOKEN = "sbp_..."
   ./scripts/supabase-auth-config.ps1
   ```
   It sets (PATCH `/v1/projects/{ref}/config/auth`):
   - `mailer_autoconfirm: false` (email sign-ups must confirm)
   - `mailer_allow_unverified_email_sign_ins: true` (unverified users can sign in; the app holds them at `/verify`)
   - `mailer_secure_email_change_enabled: true`, `security_manual_linking_enabled: true`
   - `site_url` / `uri_allow_list` (`http://localhost:3000`, `http://localhost:3000/**`)
   - the *Confirm signup*, *Reset password* and *Change email address* templates. They link to
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email|recovery|email_change`.

   By hand instead: Auth → Sign In / Providers → Email (Confirm email ON, Secure email change ON),
   Auth → Sign In / Providers → *Allow manual linking* ON, Auth → URL Configuration, Auth → Emails (templates).
   *Allow unverified email sign-ins* is only in the Management API.
3. **Google**: Google Cloud Console → APIs & Services → OAuth consent screen (External, scopes `email`, `profile`,
   `openid`) → Credentials → *Create OAuth client ID* (Web application).
   Authorized redirect URI: `https://kjlpoyddisxfdpdmweob.supabase.co/auth/v1/callback`.
   Paste the client ID / secret into Supabase → Auth → Sign In / Providers → Google (enable).
4. **X**: https://developer.x.com → Projects & Apps → your app → *User authentication settings* → Set up:
   OAuth 2.0, type *Web App*, **Request email from users ON**, callback URL as above, website URL,
   terms / privacy URLs (required for the email permission). Copy the OAuth 2.0 *Client ID* and *Client Secret*
   into Supabase → Auth → Sign In / Providers → **X / Twitter (OAuth 2.0)** (not the legacy OAuth 1.0a one).
5. **SMTP**: Supabase's built-in mailer only sends to members of the Supabase organization and about
   2 emails per hour. For real users set up custom SMTP (Auth → Emails → SMTP, e.g. Resend) and raise
   `rate_limit_email_sent`.

## Flows

| Flow | How |
|---|---|
| Sign up (email) | `/signup` (username, email, password ×2). Checks `account_username_available` / `account_email_in_use`, `signUp` with `data.username`, then `signInWithPassword` (unverified sign-in allowed) → `/verify`. |
| Sign up / in (Google, X) | `signInWithOAuth` in the browser → `/auth/callback` (`exchangeCodeForSession`). A new user goes to `/welcome` for a username. |
| Log in | `/login`: an identifier with `@` is an email; otherwise a username resolved on the server with `account_login_email`. Errors are generic. |
| Verify | `/verify`: resend (`auth.resend({type:'signup'})`), or link Google / X (`linkIdentity`). The email link → `/auth/confirm` (`verifyOtp`) → `/dashboard`. |
| Forgot password | `/forgot-password` → `resetPasswordForEmail` (same answer whether or not the account exists) → `/auth/confirm?type=recovery` → `/reset-password` → `updateUser({password})`. |
| Change email | `/account`: verified users, once every 7 days, `updateUser({email})`. Both addresses confirm (secure email change). |
| Link Google / X | `/account` → `linkIdentity` → `/auth/callback?link=…`. |
| Unlink Google / X | `/account` 連携解除 → `unlinkProvider` (`unlinkIdentity`). Refused by `unlinkProblem` (rules.ts) when it is the last login method or the account would be left unverified; a notification address that belonged to the unlinked identity falls back to the main address. |
| Resend a pending email change | `/account` 確認メールを再送する → `resendEmailChange` (`auth.resend({type:'email_change'})`; no weekly limit, Supabase's mail rate limit applies). |

**One email, one account.** An OAuth email equal to an existing account's address is linked into that account
by Supabase (automatic linking). `/auth/callback` also checks every Google / X identity email against other
users (`account_email_in_use`, which looks at `auth.users.email`, pending `email_change` and every identity
email). A conflicting *linked* identity is unlinked (`?error=email_taken`); a *just-created* OAuth user is
deleted and signed out. Signup and email change check the same function first.

## Gate

`accountGate(user, username)` in `src/lib/account/rules.ts`: `login` → `verify` → `welcome` → `ok`.
- Verified = `email_confirmed_at` is set, **or** a Google / X identity is linked (`isVerifiedUser`).
- `redirectIfNotAuthenticated` (used by every app layout) applies the whole gate.
- `src/proxy.ts` (`utils/supabase/middleware.ts`) holds unverified users: GET → `/verify`, anything else
  (server actions, `/api/chat`) → 403. Exempt: `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`,
  `/verify`, `/auth/*`, `/_next`, files with an extension (`isVerifyExemptPath`).

## Rules

| Field | Rule | Enforced by |
|---|---|---|
| Username | `^[A-Za-z0-9_]{3,20}$`, unique case-insensitively, required. First one free, then once a month (`interval '1 month'`) | CHECK + unique index + `profile_guard` (`profile_username_locked`), server actions |
| Email | Verified accounts only, once every 7 days, must confirm | server action (`account_security.email_changed_at`) |
| Password | Once every 7 days (a first password counts too) | `/reset-password` + `updatePassword` (`account_security.password_changed_at`) |
| Notification email | One of the user's emails (main + identity emails); checkbox on/off | `profile_guard` (`profile_notification_email_invalid`) |
| Photo | JPEG/PNG/WebP/GIF ≤ 2 MB, `avatars/{user_id}/…`; inherited from Google / X when empty | bucket limits + storage RLS, `validateAvatarFile` |
| Gender | `male` / `female` / `custom` + text ≤ 30, or unset | CHECK `profile_gender_check` |
| Identity (自己申告, MVP 8.7) | optional free text, 1–30 characters after trimming (`profile.self_identity`) | CHECK `profile_self_identity_length` + schema (`ACCOUNT_CONFIG.identityMax`) |
| Bio | ≤ 200 characters | CHECK `profile_bio_length` |
| Birthday | 1900-01-01 … today (Tokyo) | `profile_guard` (`profile_birthday_invalid`) + schema |

Supabase Auth has no hook on password / email updates, so those two weekly limits are enforced by the app only:
someone calling the Auth API directly with their own session could get around them. The username limit is in the DB.
Notification preferences are stored; nothing sends notifications yet.

## Database (`supabase/migrations/20261204000001_account_system.sql`)

- `profile`: `username`, `username_changed_at`, `avatar_url`, `avatar_path`, `gender`, `gender_custom`, `self_identity`, `bio`,
  `birthday`, `notification_email`, `email_notifications`, `created_at`, `updated_at`.
- `account_security(user_id, password_changed_at, email_changed_at)`: owner can read; only triggers write.
- Triggers: `handle_new_user_profile` (profile with the signup username if valid and free, OAuth photo, notification
  email), `on_auth_user_updated_account` (password / email stamps; notification email follows a changed address),
  `on_auth_identity_linked` (photo from a linked identity when empty), `profile_guard`.
- Service-role-only RPCs: `account_login_email(username)`, `account_email_in_use(email, exclude)`,
  `account_username_available(username, exclude)`. Called through `src/lib/account/lookup.ts` with
  `createAdminClient()` (`src/utils/supabase/admin.ts`, `SUPABASE_SECRET_KEY`). Nothing they return goes to the browser.
- `profile.user_id` and `projects.user_id` cascade from `auth.users`, so deleting a user removes their data
  (storage files are not cascaded).

## Code

- `src/lib/account/`: `config.ts`, `rules.ts` (pure, `rules.test.ts`), `schemas.ts`, `errors.ts`
  (`describeAccountError`), `data.ts` (`getCurrentUser`, `getCurrentProfile`, `getAccountView`, `getProfileSummary`),
  `lookup.ts`, `origin.ts`, `types.ts`.
- Routes: `(auth)/login|signup|forgot-password`, `(gate)/verify|welcome|reset-password`, `auth/confirm`,
  `auth/callback`, `account`.
- Components: `components/auth/` (forms, `oauth-buttons.tsx`), `components/account/` (the `/account` cards),
  `components/navigation/app-menu.tsx` (top-right menu).
