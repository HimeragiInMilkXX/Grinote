"use client"

import { logout } from "@/app/(auth)/actions";
import { useTransition } from "react";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";

export default function LogoutButton() {

    const [ pending, startTransition ] = useTransition();

    return (

        <Button onClick={ () => startTransition( async () => { await logout(); } ) } disabled={pending}>
            { pending && <Spinner/> }
            ログアウト
        </Button>

    )

}
