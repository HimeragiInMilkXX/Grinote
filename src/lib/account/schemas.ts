import { z } from "zod/v4";
import "@/lib/zod-locale";
import { ACCOUNT_CONFIG } from "./config";
import { USERNAME_PATTERN } from "./rules";

/** Form schemas of the auth pages and /account (used as resolvers and again in the server actions). */

export const usernameSchema = z.string()
    .trim()
    .regex( USERNAME_PATTERN, `${ACCOUNT_CONFIG.usernameMin}〜${ACCOUNT_CONFIG.usernameMax}文字の半角英数字と「_」で入力してください。` );

export const emailSchema = z.string().trim().pipe( z.email( "有効なメールアドレスを入力してください。" ) );

export const passwordSchema = z.string()
    .min( 8, "パスワードは8文字以上で入力してください。" )
    .max( 20, "パスワードは20文字以下で入力してください。" )
    .regex( /[A-Z]/, "大文字を1文字以上含めてください。" )
    .regex( /[a-z]/, "小文字を1文字以上含めてください。" )
    .regex( /[0-9]/, "数字を1文字以上含めてください。" )
    .regex( /[@$!%*?&#^()_+\-=\[\]{};':"\|,.<>\/?]/, "記号を1文字以上含めてください。" );

export const loginSchema = z.object( {
    identifier: z.string().trim().min( 1, "ユーザー名またはメールアドレスを入力してください。" ),
    password: z.string().min( 1, "パスワードを入力してください。" ),
} );
export type LoginValues = z.infer<typeof loginSchema>;

const confirmPasswordSchema = z.string().min( 1, "確認用のパスワードを入力してください。" );
const passwordsMatch: [ ( v: { password: string; confirmPassword: string } ) => boolean, { path: string[]; message: string } ] = [
    v => v.password === v.confirmPassword,
    { path: [ "confirmPassword" ], message: "パスワードが一致しません。" },
];

export const signupSchema = z.object( {
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: confirmPasswordSchema,
} ).refine( ...passwordsMatch );
export type SignupValues = z.infer<typeof signupSchema>;

export const newPasswordSchema = z.object( {
    password: passwordSchema,
    confirmPassword: confirmPasswordSchema,
} ).refine( ...passwordsMatch );
export type NewPasswordValues = z.infer<typeof newPasswordSchema>;

export const forgotPasswordSchema = z.object( {
    identifier: z.string().trim().min( 1, "ユーザー名またはメールアドレスを入力してください。" ),
} );
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export const usernameFormSchema = z.object( { username: usernameSchema } );
export type UsernameFormValues = z.infer<typeof usernameFormSchema>;

export const emailFormSchema = z.object( { email: emailSchema } );
export type EmailFormValues = z.infer<typeof emailFormSchema>;

export const GENDER_OPTIONS = [
    { value: "none", label: "未設定" },
    { value: "male", label: "男性" },
    { value: "female", label: "女性" },
    { value: "custom", label: "その他（自由入力）" },
] as const;

/** `today` is YYYY-MM-DD in Tokyo (a birthday can't be in the future). */
export const profileDetailsSchema = ( today: string ) => z.object( {
    gender: z.enum( [ "none", "male", "female", "custom" ] ),
    genderCustom: z.string().trim().max( ACCOUNT_CONFIG.genderCustomMax, `${ACCOUNT_CONFIG.genderCustomMax}文字以内で入力してください。` ),
    selfIdentity: z.string().trim().max( ACCOUNT_CONFIG.identityMax, `アイデンティティは${ACCOUNT_CONFIG.identityMax}文字以内で入力してください。` ),
    bio: z.string().max( ACCOUNT_CONFIG.bioMax, `自己紹介は${ACCOUNT_CONFIG.bioMax}文字以内で入力してください。` ),
    birthday: z.string().refine(
        v => v === "" || ( /^\d{4}-\d{2}-\d{2}$/.test( v ) && !Number.isNaN( Date.parse( v ) ) && v >= ACCOUNT_CONFIG.birthdayMin && v <= today ),
        "有効な誕生日を入力してください（未来の日付は選べません）。"
    ),
} ).refine( v => v.gender !== "custom" || v.genderCustom.length > 0, { path: [ "genderCustom" ], message: "性別を入力してください。" } );

export type ProfileDetailsValues = z.infer<ReturnType<typeof profileDetailsSchema>>;

/** Form values → `profile` columns. */
export function toProfileDetailsPatch( v: ProfileDetailsValues ) {

    const bio = v.bio.trim();
    return {
        gender: v.gender === "none" ? null : v.gender,
        gender_custom: v.gender === "custom" ? v.genderCustom.trim() : null,
        self_identity: v.selfIdentity.trim() === "" ? null : v.selfIdentity.trim(),
        bio: bio === "" ? null : bio,
        birthday: v.birthday === "" ? null : v.birthday,
    };

}

/** `profile` columns → form values. */
export function fromProfileDetails( p: { gender: string | null; gender_custom: string | null; self_identity?: string | null; bio: string | null; birthday: string | null } ): ProfileDetailsValues {

    const gender = p.gender === "male" || p.gender === "female" || p.gender === "custom" ? p.gender : "none";
    return { gender, genderCustom: p.gender_custom ?? "", selfIdentity: p.self_identity ?? "", bio: p.bio ?? "", birthday: p.birthday ?? "" };

}

export const notificationSchema = z.object( {
    enabled: z.boolean(),
    email: z.string().nullable(),
} );
export type NotificationValues = z.infer<typeof notificationSchema>;
