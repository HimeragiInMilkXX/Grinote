import { Alert, AlertDescription } from "../ui/alert";
import { CircleAlert } from "lucide-react";
import { describeAccountError } from "@/lib/account/errors";

/** An error: `code` from `?error=` (callback / confirm routes) or a ready `message`. */
export function AuthErrorNotice( { code, message }: { code?: string | string[]; message?: string } ) {

    const key = Array.isArray( code ) ? code[ 0 ] : code;
    const text = message ?? ( key ? describeAccountError( key, "処理に失敗しました。もう一度お試しください。" ) : null );
    if( !text ) return null;

    return (
        <Alert variant="destructive">
            <CircleAlert/>
            <AlertDescription> {text} </AlertDescription>
        </Alert>
    );

}

/** Success / info message. */
export function AuthInfoNotice( { children }: { children: React.ReactNode } ) {

    return (
        <Alert>
            <AlertDescription className="text-foreground"> {children} </AlertDescription>
        </Alert>
    );

}
