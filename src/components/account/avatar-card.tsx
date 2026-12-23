"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImageUp, Trash2 } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { removeAvatar, setAvatar } from "@/app/account/serverActions";
import { ACCOUNT_CONFIG, AVATAR_BUCKET } from "@/lib/account/config";
import { avatarPath, validateAvatarFile } from "@/lib/account/rules";
import { initialOf } from "../navigation/app-menu";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { AccountSection, PANEL_BUTTON, useActionMessage } from "./account-section";

/** A random id that works without `crypto.randomUUID` (plain http on a LAN address). */
function randomId(): string {

    return Date.now().toString( 36 ) + Math.random().toString( 36 ).slice( 2, 10 );

}

export default function AvatarCard( { userId, avatarUrl, name }: { userId: string; avatarUrl: string | null; name: string | null } ) {

    const router = useRouter();
    const input = useRef<HTMLInputElement>( null );
    const [ pending, startTransition ] = useTransition();
    const { setResult, node } = useActionMessage();

    function onFile( file: File | undefined ) {

        if( !file ) return;
        const invalid = validateAvatarFile( file );
        if( invalid ) { setResult( { ok: false, error: invalid } ); return; }

        startTransition( async () => {

            const path = avatarPath( userId, file.type, randomId() );
            const { error } = await createClient().storage.from( AVATAR_BUCKET ).upload( path, file, { contentType: file.type, cacheControl: "3600", upsert: false } );
            if( error ) { setResult( { ok: false, error: "画像をアップロードできませんでした。" } ); return; }

            setResult( await setAvatar( path ) );
            router.refresh();

        } );

    }

    function onRemove() {

        startTransition( async () => {

            setResult( await removeAvatar() );
            router.refresh();

        } );

    }

    return (

        <AccountSection title="プロフィール写真" description="JPEG・PNG・WebP・GIF（2MBまで）。いつでも変更できます">

            <div className="flex flex-1 items-end gap-[clamp(0.75rem,1.25vw,1.5rem)]">

                <Avatar className="size-[clamp(4.5rem,4.84vw,5.8125rem)] shrink-0">
                    { avatarUrl && <AvatarImage src={avatarUrl} alt="プロフィール写真" referrerPolicy="no-referrer"/> }
                    <AvatarFallback className="text-2xl"> { initialOf( name ) } </AvatarFallback>
                </Avatar>

                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                    <input ref={input} type="file" accept={ACCOUNT_CONFIG.avatarTypes.join( "," )} className="hidden"
                        onChange={e => { onFile( e.target.files?.[ 0 ] ); e.target.value = ""; }}/>
                    <Button type="button" className={`${PANEL_BUTTON} w-full`} onClick={() => input.current?.click()} disabled={pending}>
                        { pending ? <Spinner/> : <ImageUp/> }
                        写真を変更
                    </Button>
                    <Button type="button" variant="destructive" className={`${PANEL_BUTTON} w-full`} onClick={onRemove} disabled={pending || !avatarUrl}>
                        <Trash2/>
                        削除
                    </Button>
                </div>

            </div>

            {node}

        </AccountSection>

    );

}
