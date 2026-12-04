"use client";

import { useState } from "react";
import { Clock } from "lucide-react";
import type { AccountActionResult } from "@/lib/account/errors";
import { formatDateTimeJa } from "@/lib/account/rules";
import type { Cooldown } from "@/lib/account/data";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { cn } from "@/lib/utils";

/** Card of one /account section. */
export function AccountSection( { title, description, children, className }: { title: string; description?: React.ReactNode; children: React.ReactNode; className?: string } ) {

    return (
        <Card className={className}>
            <CardHeader>
                <CardTitle> {title} </CardTitle>
                { description && <CardDescription> {description} </CardDescription> }
            </CardHeader>
            <CardContent className="flex flex-col gap-4"> {children} </CardContent>
        </Card>
    );

}

/** "次に変更できる日" line while a cooldown runs. */
export function CooldownNote( { cooldown, label }: { cooldown: Cooldown; label: string } ) {

    if( cooldown.allowed || !cooldown.nextAt ) return null;

    return (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-4"/>
            {label}次に変更できるのは {formatDateTimeJa( cooldown.nextAt )} です。
        </p>
    );

}

/** Last action result shown under a form. */
export function useActionMessage() {

    const [ result, setResult ] = useState<AccountActionResult | null>( null );

    const node = result ? (
        <p className={cn( "text-sm", result.ok ? "text-emerald-700" : "text-destructive" )} role={result.ok ? "status" : "alert"}>
            { result.ok ? result.message : result.error }
        </p>
    ) : null;

    return { setResult, node };

}
