import { AuthErrorNotice, AuthInfoNotice } from "../auth/auth-card";

type Param = string | string[] | undefined;
const first = ( p: Param ) => Array.isArray( p ) ? p[ 0 ] : p;

/** Messages carried back to /account by /auth/confirm, /auth/callback and /reset-password. */
export default function AccountNotices( { email, password, error }: { email: Param; password: Param; error: Param } ) {

    const e = first( email );
    const p = first( password );

    return (
        <>
            <AuthErrorNotice code={first( error )}/>
            { e === "updated" && <AuthInfoNotice> メールアドレスを変更しました。 </AuthInfoNotice> }
            { e === "half" && <AuthInfoNotice> 1通目の確認が完了しました。もう一方のアドレスに届いたリンクも開くと、変更が完了します。 </AuthInfoNotice> }
            { p === "updated" && <AuthInfoNotice> パスワードを変更しました。次の変更は7日後からできます。 </AuthInfoNotice> }
        </>
    );

}
