import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../ui/card";
import { Alert, AlertDescription } from "../ui/alert";
import { CircleAlert } from "lucide-react";
import { describeAccountError } from "@/lib/account/errors";

type AuthCardProps = {
    title: string;
    description?: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
};

/** Card frame of the auth / gate pages. */
export function AuthCard( { title, description, children, footer }: AuthCardProps ) {

    return (

        <Card className="w-full sm:max-w-md">
            <CardHeader>
                <CardTitle> {title} </CardTitle>
                { description && <CardDescription> {description} </CardDescription> }
            </CardHeader>
            <CardContent className="flex flex-col gap-5"> {children} </CardContent>
            { footer && <CardFooter className="flex flex-col items-stretch gap-2 text-sm"> {footer} </CardFooter> }
        </Card>

    );

}

/** "または" divider between the password form and the OAuth buttons. */
export function OrDivider() {

    return (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border"/>
            または
            <span className="h-px flex-1 bg-border"/>
        </div>
    );

}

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
