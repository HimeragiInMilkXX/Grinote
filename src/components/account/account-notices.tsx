import { describeAccountError } from "@/lib/account/errors";

type Param = string | string[] | undefined;
const first = ( p: Param ) => Array.isArray( p ) ? p[ 0 ] : p;

/** Messages carried back to /account by /auth/confirm, /auth/callback and /reset-password: plain text under the title (no box, like the auth screens). */
export default function AccountNotices( { email, password, error }: { email: Param; password: Param; error: Param } ) {

    const e = first( email );
    const p = first( password );
    const code = first( error );

    const notices: { tone: "error" | "info"; text: string }[] = [
        ...( code ? [ { tone: "error" as const, text: describeAccountError( code, "処理に失敗しました。もう一度お試しください。" ) } ] : [] ),
        ...( e === "updated" ? [ { tone: "info" as const, text: "メールアドレスを変更しました" } ] : [] ),
        ...( e === "half" ? [ { tone: "info" as const, text: "1通目の確認が完了しました。もう一方のアドレスに届いたリンクも開くと、変更が完了します" } ] : [] ),
        ...( p === "updated" ? [ { tone: "info" as const, text: "パスワードを変更しました。次の変更は7日後からできます" } ] : [] ),
    ];

    if( notices.length === 0 ) return null;

    return (
        <div className="flex flex-col gap-1">
            { notices.map( n => (
                <p key={n.text} role={n.tone === "error" ? "alert" : "status"} className={n.tone === "error" ? "text-[clamp(0.875rem,0.94vw,1.125rem)] text-destructive" : "text-[clamp(0.875rem,0.94vw,1.125rem)] text-teal"}>
                    {n.text}
                </p>
            ) ) }
        </div>
    );

}
