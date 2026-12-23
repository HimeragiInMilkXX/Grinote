"use client";

import { changeCharacterRoster, type CharacterOperation } from "@/app/project/[projectId]/(ready)/character/serverActions";
import CharacterPickCarousel, { type CharacterPickCarouselHandle } from "@/components/project/new/character/character-pick-carousel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { characterThumbnail } from "@/lib/character/level";
import { activeCharacterOf, allowedCharacterSlots, characterAward, CHARACTER_LEVEL_CAP, CHARACTER_SLOT_LIMIT, transferableOverflow } from "@/lib/character/roster";
import { EDGE_ANGLE, pieceCenter } from "@/lib/character/roster-geometry";
import type { InventoryView } from "@/lib/inventory/data";
import { cn } from "@/lib/utils";
import { Lock } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
import { toast } from "sonner";

type Props = {
    view: InventoryView;
    catalog: CharacterSummary[];
    hasOpenTask: boolean;
    busy: boolean;
    setBusy: ( busy: boolean ) => void;
    onChanged: ( view: InventoryView ) => void;
    sheetOpen: boolean;
    onSheetOpenChange: ( open: boolean ) => void;
};

const formatXp = ( value: number ) => Number( value ).toLocaleString( "ja-JP" );

const SWITCH_BLOCKED = "タスクを終了してレポートを提出すると、アクティブなキャラクターを切り替えられます";

/**
 * The roster of the Character screen: three slanted pieces on the edge of the right panel (Figma `Group 10`),
 * the 仲間 sheet (Figma `Sheet / Character / RosterManager`) and the acquire / transfer dialogs.
 * The piece of the active character glows; clicking another one makes that character active.
 */
export default function CharacterRosterManager( { view, catalog, hasOpenTask, busy, setBusy, onChanged, sheetOpen, onSheetOpenChange }: Props ) {

    const { roster } = view;
    const active = activeCharacterOf( roster );
    const slotCapacity = allowedCharacterSlots( roster );

    const [ panel, setPanel ] = useState<"acquire" | "transfer" | null>( null );
    const [ name, setName ] = useState( "" );
    const [ donorId, setDonorId ] = useState<string | null>( null );
    const [ recipientId, setRecipientId ] = useState<string | null>( null );
    const [ amountInput, setAmountInput ] = useState( "" );
    const [ errorMessage, setErrorMessage ] = useState( "" );
    const carousel = useRef<CharacterPickCarouselHandle>( null );
    const request = useRef<{ signature: string; id: string } | null>( null );
    const submitting = useRef( false );

    const donor = roster.find( person => person.id === donorId );
    const recipients = roster.filter( person => person.id !== donorId && Number( person.growth_xp ) < Number( person.xp_cap ) );
    const recipient = recipients.find( person => person.id === recipientId );
    const amount = Number( amountInput );
    const validAmount = Number.isInteger( amount ) && amount > 0 && amount <= 2147483647;
    const transferred = donor && recipient && validAmount
        ? transferableOverflow( amount, Number( donor.overflow_xp ), Number( recipient.growth_xp ), Number( recipient.xp_cap ) ) : 0;
    const preview = recipient && transferred > 0 ? characterAward( recipient, transferred ) : null;

    function closePanel() {
        if( submitting.current ) return;
        setPanel( null );
        setErrorMessage( "" );
    }

    function openAcquire() {
        setName( "" );
        setErrorMessage( "" );
        onSheetOpenChange( false );
        setPanel( "acquire" );
    }

    function openTransfer( id: string ) {
        setDonorId( id );
        setRecipientId( null );
        setAmountInput( "" );
        setErrorMessage( "" );
        onSheetOpenChange( false );
        setPanel( "transfer" );
    }

    async function submit( operation: CharacterOperation ) {

        if( busy || submitting.current ) return;

        const signature = JSON.stringify( operation );
        if( request.current?.signature !== signature ) request.current = { signature, id: crypto.randomUUID() };

        submitting.current = true;
        setBusy( true );
        setErrorMessage( "" );

        try {

            const result = await changeCharacterRoster( view.projectId, request.current.id, operation );
            if( result.view ) onChanged( result.view );

            if( !result.ok ) {
                setErrorMessage( result.message );
                if( !panel ) toast.error( result.message );
                return;
            }

            request.current = null;
            setPanel( null );
            toast.success( operation.kind === "switch" ? "アクティブなキャラクターを切り替えました。"
                : operation.kind === "acquire" ? "新しい仲間を迎えました。"
                : `${formatXp( result.transferred ?? 0 )} XPを渡しました。` );

        } catch {

            const message = "更新結果を確認できませんでした。同じ内容でもう一度お試しください。";
            setErrorMessage( message );
            if( !panel ) toast.error( message );

        } finally {

            submitting.current = false;
            setBusy( false );

        }

    }

    const switchTo = ( person: typeof roster[number] ) => submit( { kind: "switch", active: { id: active.id, version: active.version }, target: { id: person.id, version: person.version } } );

    const hasFreeSlot = roster.length < slotCapacity;

    return (
        <>

            {/* the three pieces */}
            <nav aria-label="仲間" className="pointer-events-none absolute inset-0 z-10">

                { Array.from( { length: CHARACTER_SLOT_LIMIT }, ( _, index ) => {

                    const slot = index + 1;
                    const person = roster.find( entry => entry.slot === slot );
                    const unlocked = slot <= slotCapacity;
                    const center = pieceCenter( index );
                    const isActive = person?.is_active ?? false;
                    const blocked = !!person && !isActive && ( hasOpenTask || busy );

                    const label = person
                        ? ( isActive ? `${person.given_name}（アクティブ）` : `${person.given_name}に切り替える` )
                        : unlocked ? "新しい仲間を迎える" : "未解放のスロット";

                    const tip = person
                        ? ( isActive ? `${person.given_name}・${person.characters.name}・Lv.${person.level}` : hasOpenTask ? SWITCH_BLOCKED : `${person.given_name}に切り替える` )
                        : unlocked ? "新しい仲間を迎える"
                        : `${slot - 1}体の仲間がそれぞれ初めてLv.${CHARACTER_LEVEL_CAP}に達すると解放されます`;

                    return (
                        <Tooltip key={slot}>
                            <TooltipTrigger
                                render={
                                    <button
                                        type="button"
                                        aria-label={label}
                                        aria-current={isActive || undefined}
                                        aria-disabled={blocked || !unlocked || undefined}
                                        onClick={() => {
                                            if( person ) { if( !isActive && !blocked ) void switchTo( person ); return; }
                                            if( unlocked && !busy && catalog.length > 0 ) openAcquire();
                                        }}
                                        className={cn(
                                            "group pointer-events-auto absolute flex h-[25dvh] w-[2.6vw] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center outline-none",
                                            ( blocked || !unlocked ) && "cursor-not-allowed",
                                        )}
                                        style={{ left: `${center.x}vw`, top: `${center.y}dvh`, rotate: EDGE_ANGLE }}
                                    />
                                }
                            >
                                <span
                                    aria-hidden
                                    className={cn(
                                        "block h-[22.25dvh] w-[max(4px,.41vw)] transition-[background-color,box-shadow,opacity] duration-300 group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-white motion-reduce:transition-none",
                                        isActive ? "bg-white shadow-[0_0_.9vw_.15vw_rgb(255_255_255/.65)]"
                                            : person ? ( blocked ? "bg-white/19" : "bg-white/19 group-hover:bg-white/55" )
                                            : unlocked ? "bg-white/12 group-hover:bg-white/45"
                                            : "bg-white/8",
                                    )}
                                />
                            </TooltipTrigger>
                            <TooltipContent side="left" className="max-w-64">{tip}</TooltipContent>
                        </Tooltip>
                    );

                } ) }

            </nav>

            {/* 仲間 sheet */}
            <Sheet open={sheetOpen} onOpenChange={onSheetOpenChange}>
                <SheetContent className="w-full gap-3.5 overflow-y-auto px-5 py-6 sm:max-w-[440px]">

                    <SheetHeader className="p-0 pr-9">
                        <SheetTitle className="text-base font-semibold">仲間（{roster.length} / {CHARACTER_SLOT_LIMIT}）</SheetTitle>
                    </SheetHeader>

                    { hasOpenTask && <p className="text-[11px] text-white/65">{SWITCH_BLOCKED}</p> }

                    { Array.from( { length: CHARACTER_SLOT_LIMIT }, ( _, index ) => {

                        const slot = index + 1;
                        const person = roster.find( entry => entry.slot === slot );

                        if( !person ) {

                            if( slot <= slotCapacity ) return null;

                            return (
                                <div key={slot} className="flex flex-col gap-1 rounded-lg bg-selected p-3.5 opacity-65">
                                    <p className="flex items-center gap-1.5 text-[13px] font-semibold text-white/80"><Lock aria-hidden className="size-3.5"/>未解放スロット（{slot} / {CHARACTER_SLOT_LIMIT}）</p>
                                    <p className="text-[11px] text-white/55">{slot - 1}体の仲間がそれぞれ初めてLv.{CHARACTER_LEVEL_CAP}に達すると解放されます</p>
                                </div>
                            );

                        }

                        const canTransfer = Number( person.overflow_xp ) > 0
                            && roster.some( other => other.id !== person.id && Number( other.growth_xp ) < Number( other.xp_cap ) );

                        return (
                            <div key={slot} className={cn( "flex flex-col gap-2 rounded-lg p-3.5", person.is_active ? "border-[1.2px] border-teal bg-panel" : "bg-selected" )}>
                                <div className="flex items-center gap-3">
                                    <Image src={characterThumbnail( person.characters )} alt="" width={44} height={44} className="size-11 shrink-0 rounded-lg bg-dark"/>
                                    <div className="flex min-w-0 flex-col gap-1.5">
                                        <p className={cn( "text-sm font-semibold break-words", person.is_active ? "text-teal" : "text-white" )}>{person.given_name}{ person.is_active && "（アクティブ）" }</p>
                                        <p className="text-[11px] text-white/85">{person.characters.name} ・ Lv.{person.level} ・ 成長XP {formatXp( person.growth_xp )} / {formatXp( person.xp_cap )}</p>
                                    </div>
                                </div>
                                <p className="text-[11px] text-white/60">累計 {formatXp( person.lifetime_xp )} XP ・ 受取 {formatXp( person.received_xp )} XP ・ 余剰 {formatXp( person.overflow_xp )} XP</p>
                                { ( !person.is_active || canTransfer ) && (
                                    <div className="flex flex-wrap gap-2">
                                        { !person.is_active && <Button size="modal" disabled={busy || hasOpenTask} aria-label={`${person.given_name}をアクティブにする`}
                                            onClick={() => void switchTo( person )}>アクティブにする</Button> }
                                        { canTransfer && <Button size="modal" variant="secondary" disabled={busy} aria-label={`${person.given_name}の余剰XPを渡す`}
                                            onClick={() => openTransfer( person.id )}>余剰XPを渡す</Button> }
                                    </div>
                                ) }
                            </div>
                        );

                    } ) }

                    { hasFreeSlot && (
                        <Button size="modal" className="self-start" disabled={busy || catalog.length === 0} onClick={openAcquire}>＋ 新しい仲間を迎える</Button>
                    ) }

                </SheetContent>
            </Sheet>

            <Dialog open={panel === "acquire"} onOpenChange={open => { if( !open ) closePanel(); }}>
                <DialogContent className="max-h-[90dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>新しい仲間を迎える</DialogTitle>
                        <DialogDescription>仲間にしたいキャラクターを選び、名前をつけてください。同じ種類も選べます。</DialogDescription>
                    </DialogHeader>
                    <div className="px-3"><CharacterPickCarousel ref={carousel} characters={catalog}/></div>
                    <form className="flex flex-col gap-4" onSubmit={event => {
                        event.preventDefault();
                        const catalogId = carousel.current?.getPickedCharacterId();
                        if( catalogId && name.trim() ) void submit( { kind: "acquire", active: { id: active.id, version: active.version }, catalogId, name: name.trim() } );
                    }}>
                        <Field><FieldLabel htmlFor="roster-name">キャラクターの名前</FieldLabel>
                            <Input id="roster-name" value={name} maxLength={160} onChange={event => setName( event.target.value )} disabled={busy} required/>
                        </Field>
                        { errorMessage && <p role="alert" className="text-xs text-destructive">{errorMessage}</p> }
                        <DialogFooter>
                            <Button type="button" size="modal" variant="secondary" onClick={closePanel} disabled={busy}>キャンセル</Button>
                            <Button type="submit" size="modal" disabled={busy || !name.trim()}>迎える</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={panel === "transfer"} onOpenChange={open => { if( !open ) closePanel(); }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>余剰XPを渡す</DialogTitle>
                        <DialogDescription>{donor?.given_name}の余剰XP：{formatXp( donor?.overflow_xp ?? 0 )} XP。受け取り先の成長上限を超える分は手元に残ります。</DialogDescription>
                    </DialogHeader>
                    <form className="flex flex-col gap-4" onSubmit={event => {
                        event.preventDefault();
                        if( donor && recipient && transferred > 0 ) void submit( { kind: "transfer",
                            donor: { id: donor.id, version: donor.version }, recipient: { id: recipient.id, version: recipient.version }, amount } );
                    }}>
                        <Field>
                            <FieldLabel htmlFor="roster-recipient">受け取るキャラクター</FieldLabel>
                            <Select value={recipient?.id ?? null} onValueChange={setRecipientId} disabled={busy}>
                                <SelectTrigger id="roster-recipient"><SelectValue>{recipient?.given_name ?? "選択してください"}</SelectValue></SelectTrigger>
                                <SelectContent alignItemWithTrigger={false}>
                                    { recipients.map( person => <SelectItem key={person.id} value={person.id}>{person.given_name}（Lv.{person.level}）</SelectItem> ) }
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field><FieldLabel htmlFor="roster-xp-amount">渡したいXP</FieldLabel>
                            <Input id="roster-xp-amount" type="number" min={1} max={2147483647} step={1} value={amountInput}
                                onChange={event => setAmountInput( event.target.value )} disabled={busy} required/>
                        </Field>
                        { preview && recipient && (
                            <div role="status" className="flex flex-col gap-1 rounded-lg bg-selected px-3.5 py-3 text-xs text-white/85">
                                <p className="text-[13px] font-semibold text-teal">{formatXp( transferred )} XPを渡す</p>
                                <p>Lv.{recipient.level} → Lv.{preview.levelAfter}（成長XP {formatXp( preview.after )}）</p>
                            </div>
                        ) }
                        { errorMessage && <p role="alert" className="text-xs text-destructive">{errorMessage}</p> }
                        <DialogFooter>
                            <Button type="button" size="modal" variant="secondary" onClick={closePanel} disabled={busy}>キャンセル</Button>
                            <Button type="submit" size="modal" disabled={busy || transferred === 0}>渡す</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

        </>
    );

}
