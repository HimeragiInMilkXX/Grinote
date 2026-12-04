"use client";

import { useEffect, useState } from "react";
import { useSetAtom } from "jotai";
import { rewardChoicesPendingAtom } from "@/atoms/inventory_atoms";
import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MailboxDialog } from "@/components/inventory/mailbox-dialog";
import { TaskLootCard } from "@/components/inventory/task-loot-card";
import type { InventoryView } from "@/lib/inventory/data";
import type { TaskLoot } from "@/lib/inventory/loot";

/** Delay so the XP animation plays before the choices cover it. */
const REWARD_CHOICES_DELAY_MS = 2500;

interface TaskCompleteRewardsProps {
    projectId: string;
    recordId: number;
    loot: TaskLoot | null;
    view: InventoryView | null;
    /** First visit: open the choice dialog by itself when this task left choices. */
    autoOpen: boolean;
}

/**
 * The items a completed task gave, and the rewards that need a choice (overflow, time bonus).
 * Choices not made here stay in the mailbox (character page).
 */
export default function TaskCompleteRewards( { projectId, recordId, loot, view: initialView, autoOpen }: TaskCompleteRewardsProps ) {

    const [ view, setView ] = useState( initialView );
    const pending = view?.mailbox.filter( m => m.record_id === recordId ) ?? [];
    const [ open, setOpenState ] = useState( false );
    const setChoicesPending = useSetAtom( rewardChoicesPendingAtom );

    const setOpen = ( value: boolean ) => {
        setOpenState( value );
        if( !value ) setChoicesPending( false );
    };

    // First visit: open the choices after the XP animation; the next-action popup waits for them
    useEffect( () => {

        if( !autoOpen || pending.length === 0 ) return;

        setChoicesPending( true );
        const timer = setTimeout( () => setOpenState( true ), REWARD_CHOICES_DELAY_MS );

        return () => { clearTimeout( timer ); setChoicesPending( false ); };

    }, [] );

    // every choice claimed (the dialog disappears): let the next-action popup open
    useEffect( () => { if( pending.length === 0 ) setChoicesPending( false ); }, [ pending.length ] );

    if( !loot ) return <p className="text-sm text-muted-foreground">この記録にはアイテム報酬の記録がありません（旧バージョン）。</p>;

    return (
        <div className="flex flex-col gap-2">
            <TaskLootCard loot={loot}/>

            { pending.length > 0 && view && <>
                <Button onClick={() => setOpen( true )} className="cursor-pointer">
                    <Inbox/> 選んで受け取る報酬があります（{pending.length}）
                </Button>
                <MailboxDialog projectId={projectId} open={open} onOpenChange={setOpen} items={pending}
                    state={view.state} prefs={view.prefs} onClaimed={setView}
                    title="選べる報酬"
                    description="このタスクで手に入った、選んで受け取る報酬です。あとで選ぶ場合は閉じてください（キャラクター画面の郵便箱に残ります）。"/>
            </> }
        </div>
    );

}
