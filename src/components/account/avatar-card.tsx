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
import { AccountSection, useActionMessage } from "./account-section";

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

        <AccountSection title="プロフィール写真" description="JPEG・PNG・WebP・GIF（2MBまで）。いつでも変更できます。">

            <div className="flex items-center gap-4">
                <Avatar className="size-20">
                    { avatarUrl && <AvatarImage src={avatarUrl} alt="プロフィール写真" referrerPolicy="no-referrer"/> }
                    <AvatarFallback className="text-2xl"> { initialOf( name ) } </AvatarFallback>
                </Avatar>

                <div className="flex flex-wrap gap-2">
                    <input ref={input} type="file" accept={ACCOUNT_CONFIG.avatarTypes.join( "," )} className="hidden"
                        onChange={e => { onFile( e.target.files?.[ 0 ] ); e.target.value = ""; }}/>
                    <Button variant="outline" onClick={() => input.current?.click()} disabled={pending}>
                        { pending ? <Spinner/> : <ImageUp/> }
                        写真を変更
                    </Button>
                    { avatarUrl && (
                        <Button variant="ghost" onClick={onRemove} disabled={pending}>
                            <Trash2/>
                            削除
                        </Button>
                    ) }
                </div>
            </div>

            {node}

        </AccountSection>

    );

}
