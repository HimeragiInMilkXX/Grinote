"use client";

import { errorText } from "@/lib/errors/display";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { scheduleVersionAtom } from "@/atoms/schedule_atoms";
import { dayLabel } from "@/lib/next-action/labels";
import { applyScheduleChanges, type ScheduleActionResult } from "@/lib/schedule/actions";
import type { ScheduleEntry } from "@/lib/schedule/types";
import { cn } from "@/lib/utils";
import { useSetAtom } from "jotai";
import { Repeat } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

type Choice = { kind: "today" } | { kind: "date"; date: string } | { kind: "remove" };

const laterKey = ( projectId: string, todayKey: string ) => `grinote:carry-over-later:${projectId}:${todayKey}`;

/**
 * 持ち越し, confirmed by the user (MVP 8.6): past unfinished schedule entries are never moved to
 * today silently. This dialog lists them; each goes to today, to another day (today … target
 * date) or is removed. 後で hides it for this browser session (it comes back on the next visit).
 */
export default function CarryOverDialog( { projectId, todayKey, goalKey, entries, onApplied }: {
    projectId: string;
    todayKey: string;
    goalKey: string | null;
    /** the overdue entries (oldest first) */
    entries: ScheduleEntry[];
    /** called with the fresh schedule after the changes were saved */
    onApplied?: ( res: Extract<ScheduleActionResult, { ok: true }> ) => void;
} ) {

    const router = useRouter();
    const bumpVersion = useSetAtom( scheduleVersionAtom );
    const [ open, setOpen ] = useState( false );
    const [ busy, setBusy ] = useState( false );
    const [ choices, setChoices ] = useState<Record<string, Choice>>( {} );

    const ids = entries.map( e => e.id ).join( "," );

    useEffect( () => {
        if( entries.length === 0 ) { setOpen( false ); return; }
        let later = false;
        try { later = sessionStorage.getItem( laterKey( projectId, todayKey ) ) === ids; } catch { /* storage blocked */ }
        setChoices( Object.fromEntries( entries.map( e => [ e.id, { kind: "today" } as Choice ] ) ) );
        setOpen( !later );
    }, [ ids, projectId, todayKey ] ); // eslint-disable-line react-hooks/exhaustive-deps

    if( entries.length === 0 ) return null;

    const choiceOf = ( id: string ): Choice => choices[ id ] ?? { kind: "today" };
    const setChoice = ( id: string, c: Choice ) => setChoices( prev => ( { ...prev, [ id ]: c } ) );

    const later = () => {
        try { sessionStorage.setItem( laterKey( projectId, todayKey ), ids ); } catch { /* ignore */ }
        setOpen( false );
    };

    const invalidDate = entries.some( e => {
        const c = choiceOf( e.id );
        return c.kind === "date" && ( !c.date || c.date < todayKey || ( !!goalKey && c.date > goalKey ) );
    } );

    const confirm = async () => {
        setBusy( true );
        try {
            const move = entries.flatMap( e => {
                const c = choiceOf( e.id );
                return c.kind === "today" ? [ { item_id: e.id, date: todayKey } ] : c.kind === "date" ? [ { item_id: e.id, date: c.date } ] : [];
            } );
            const remove = entries.filter( e => choiceOf( e.id ).kind === "remove" ).map( e => ( { item_id: e.id } ) );
            const res = await applyScheduleChanges( projectId, { add: [], move, remove } );
            if( !res.ok ) {
                toast.error( res.message, { description: res.problems?.join( "\n" ) } );
                return;
            }
            toast.success( "未完了の予定を整理しました", res.warnings.length ? { description: res.warnings.join( "\n" ) } : undefined );
            setOpen( false );
            bumpVersion( v => v + 1 );
            onApplied?.( res );
            router.refresh();
        } catch( e ) {
            toast.error( errorText( e, "スケジュールを更新できませんでした" ) );
        } finally {
            setBusy( false );
        }
    };

    return (
        <Dialog open={open} onOpenChange={ o => { if( !o && !busy ) later(); } }>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>終わっていない予定があります（{ entries.length }件）</DialogTitle>
                    <DialogDescription>
                        過ぎた日の予定です。今日に持ち越すか、別の日に移すか、予定から外すかを選んでください。選ぶまでは今日の予定には入りません。
                    </DialogDescription>
                </DialogHeader>

                <ul className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
                    { entries.map( e => {
                        const c = choiceOf( e.id );
                        return (
                            <li key={e.id} className="flex flex-col gap-1.5 rounded-lg border p-2">
                                <div className="flex items-start gap-2">
                                    { e.isLoop && <Repeat className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-label="繰り返し"/> }
                                    <div className="flex min-w-0 flex-col">
                                        { e.path.length > 0 && <span className="truncate text-[0.7rem] text-muted-foreground">{ e.path.join( " › " ) }</span> }
                                        <span className="text-sm font-medium">{ e.name }</span>
                                        <span className="text-[0.7rem] text-amber-700">予定日：{ dayLabel( e.dayKey, todayKey ) }</span>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={`「${e.name}」をどうするか`}>
                                    <ChoiceButton selected={c.kind === "today"} onClick={ () => setChoice( e.id, { kind: "today" } ) }>今日へ</ChoiceButton>
                                    <ChoiceButton selected={c.kind === "date"} onClick={ () => setChoice( e.id, { kind: "date", date: c.kind === "date" ? c.date : todayKey } ) }>日付を選ぶ</ChoiceButton>
                                    <ChoiceButton selected={c.kind === "remove"} destructive onClick={ () => setChoice( e.id, { kind: "remove" } ) }>外す</ChoiceButton>
                                    { c.kind === "date" && (
                                        <DatePicker aria-label="移動先の日付" className="h-7 w-48 text-xs"
                                            min={todayKey} max={goalKey ?? undefined} value={c.date}
                                            onChange={ date => setChoice( e.id, { kind: "date", date } ) }/>
                                    ) }
                                </div>
                            </li>
                        );
                    } ) }
                </ul>

                <DialogFooter className="gap-2 sm:justify-between">
                    <Button variant="ghost" size="sm" onClick={ () => setChoices( Object.fromEntries( entries.map( e => [ e.id, { kind: "today" } as Choice ] ) ) ) } disabled={busy}>
                        すべて今日へ
                    </Button>
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={later} disabled={busy}>後で</Button>
                        <Button size="sm" onClick={confirm} disabled={busy || invalidDate}>{ busy ? "保存中…" : "確定" }</Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}

function ChoiceButton( { selected, destructive = false, onClick, children }: { selected: boolean, destructive?: boolean, onClick: () => void, children: React.ReactNode } ) {
    return (
        <button type="button" role="radio" aria-checked={selected} onClick={onClick}
            className={cn(
                "rounded-md border px-2.5 py-1 text-xs cursor-pointer",
                selected ? ( destructive ? "border-destructive bg-destructive text-white" : "border-primary bg-primary text-primary-foreground" ) : "bg-background hover:bg-muted",
            )}>
            { children }
        </button>
    );
}
