"use client";

import { atom, getDefaultStore, useAtomValue } from "jotai";
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export type ConfirmOptions = {
    title: string;
    description?: string;
    confirmLabel: string;
    cancelLabel: string;
    /** Red confirm button (discarding or deleting something). */
    destructive?: boolean;
};

type Pending = ConfirmOptions & { resolve: ( ok: boolean ) => void };

const pendingAtom = atom<Pending | null>( null );

/** Opens the shared confirmation dialog; resolves `true` on the confirm button, `false` on cancel / Esc. */
export function confirmDialog( options: ConfirmOptions ): Promise<boolean> {

    const store = getDefaultStore();

    // a second request while one is open cancels the first
    store.get( pendingAtom )?.resolve( false );

    return new Promise( resolve => store.set( pendingAtom, { ...options, resolve } ) );

}

/** Figma `Dialog / Shared / UnsavedChangesGuard`. */
export function confirmDiscard(): Promise<boolean> {

    return confirmDialog( {
        title: "保存されていない変更を破棄しますか？",
        description: "このまま移動すると、編集中の内容（ツリー・メモ・設定）が失われます",
        confirmLabel: "破棄して移動",
        cancelLabel: "編集に戻る",
        destructive: true,
    } );

}

/** Mounted once in the root layout. */
export default function ConfirmDialogHost() {

    const pending = useAtomValue( pendingAtom );

    function settle( ok: boolean ) {

        if( !pending ) return;
        getDefaultStore().set( pendingAtom, null );
        pending.resolve( ok );

    }

    return (

        <AlertDialog open={pending !== null} onOpenChange={open => { if( !open ) settle( false ); }}>
            <AlertDialogContent>
                { pending && (
                    <>
                        <AlertDialogHeader>
                            <AlertDialogTitle>{pending.title}</AlertDialogTitle>
                            { pending.description && <AlertDialogDescription>{pending.description}</AlertDialogDescription> }
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <Button variant="outline" onClick={() => settle( false )}>{pending.cancelLabel}</Button>
                            <Button variant={pending.destructive ? "destructive" : "default"} onClick={() => settle( true )}>{pending.confirmLabel}</Button>
                        </AlertDialogFooter>
                    </>
                ) }
            </AlertDialogContent>
        </AlertDialog>

    );

}
