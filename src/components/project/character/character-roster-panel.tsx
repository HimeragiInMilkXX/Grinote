"use client";

import { changeCharacterRoster, type CharacterOperation } from "@/app/project/[projectId]/(ready)/character/serverActions";
import CharacterPickCarousel, { type CharacterPickCarouselHandle } from "@/components/project/new/character/character-pick-carousel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { characterThumbnail } from "@/lib/character/level";
import { activeCharacterOf, allowedCharacterSlots, characterAward, CHARACTER_LEVEL_CAP, CHARACTER_SLOT_LIMIT, transferableOverflow } from "@/lib/character/roster";
import type { InventoryView } from "@/lib/inventory/data";
import { Lock, Plus } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
import { toast } from "sonner";

type Props = {
    view: InventoryView;
    catalog: CharacterSummary[];
    hasOpenTask: boolean;
    busy: boolean;
    setBusy: (busy: boolean) => void;
    onChanged: (view: InventoryView) => void;
};

function formatXp(value: number) {
    return Number(value).toLocaleString("ja-JP");
}

export default function CharacterRosterPanel({ view, catalog, hasOpenTask, busy, setBusy, onChanged }: Props) {
    const { roster } = view;
    const active = activeCharacterOf(roster);
    const slotCapacity = allowedCharacterSlots(roster);
    const [panel, setPanel] = useState<"acquire" | "transfer" | null>(null);
    const [name, setName] = useState("");
    const [donorId, setDonorId] = useState<string | null>(null);
    const [recipientId, setRecipientId] = useState<string | null>(null);
    const [amountInput, setAmountInput] = useState("");
    const [errorMessage, setErrorMessage] = useState("");
    const carousel = useRef<CharacterPickCarouselHandle>(null);
    const request = useRef<{ signature: string; id: string } | null>(null);
    const submitting = useRef(false);
    const donor = roster.find(person => person.id === donorId);
    const recipients = roster.filter(person => person.id !== donorId && Number(person.growth_xp) < Number(person.xp_cap));
    const recipient = recipients.find(person => person.id === recipientId);
    const amount = Number(amountInput);
    const validAmount = Number.isInteger(amount) && amount > 0 && amount <= 2147483647;
    const transferred = donor && recipient && validAmount
        ? transferableOverflow(amount, Number(donor.overflow_xp), Number(recipient.growth_xp), Number(recipient.xp_cap)) : 0;
    const preview = recipient && transferred > 0 ? characterAward(recipient, transferred) : null;

    function closePanel() {
        if (submitting.current) return;
        setPanel(null);
        setErrorMessage("");
    }

    async function submit(operation: CharacterOperation) {
        if (busy || submitting.current) return;
        const signature = JSON.stringify(operation);
        if (request.current?.signature !== signature) request.current = { signature, id: crypto.randomUUID() };
        submitting.current = true;
        setBusy(true);
        setErrorMessage("");
        try {
            const result = await changeCharacterRoster(view.projectId, request.current.id, operation);
            if (result.view) onChanged(result.view);
            if (!result.ok) {
                setErrorMessage(result.message);
                if (!panel) toast.error(result.message);
                return;
            }
            request.current = null;
            setPanel(null);
            toast.success(operation.kind === "switch" ? "アクティブなキャラクターを切り替えました。"
                : operation.kind === "acquire" ? "新しい仲間を迎えました。"
                : `${formatXp(result.transferred ?? 0)} XPを渡しました。`);
        } catch {
            const message = "更新結果を確認できませんでした。同じ内容でもう一度お試しください。";
            setErrorMessage(message);
            if (!panel) toast.error(message);
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>仲間（{roster.length} / {CHARACTER_SLOT_LIMIT}）</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
                {hasOpenTask && <p className="text-sm text-muted-foreground">タスクを終了してレポートを提出すると、アクティブなキャラクターを切り替えられます。</p>}
                <ol className="grid gap-3 md:grid-cols-3">
                    {Array.from({ length: CHARACTER_SLOT_LIMIT }, (_, index) => {
                        const slot = index + 1;
                        const person = roster.find(entry => entry.slot === slot);
                        if (!person) return (
                            <li key={slot} className="flex min-h-36 flex-col items-start justify-center gap-2 rounded-xl border border-dashed px-4 py-3">
                                {slot <= slotCapacity ? (
                                    <Button variant="outline" disabled={busy || catalog.length === 0}
                                        onClick={() => { setName(""); setErrorMessage(""); setPanel("acquire"); }}>
                                        <Plus aria-hidden/>新しい仲間を迎える
                                    </Button>
                                ) : (
                                    <>
                                        <p className="flex items-center gap-2 text-sm font-medium"><Lock aria-hidden className="size-4"/>未解放</p>
                                        <p className="text-sm text-muted-foreground">{slot - 1}体の仲間がそれぞれ初めてLv.{CHARACTER_LEVEL_CAP}に達すると解放されます。</p>
                                    </>
                                )}
                            </li>
                        );
                        const canTransfer = Number(person.overflow_xp) > 0
                            && roster.some(other => other.id !== person.id && Number(other.growth_xp) < Number(other.xp_cap));
                        return (
                            <li key={slot} className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3">
                                <div className="flex items-center gap-3">
                                    <Image src={characterThumbnail(person.characters)} alt="" width={52} height={52} className="rounded-lg bg-muted"/>
                                    <div className="min-w-0">
                                        <h3 className="break-words font-semibold">{person.given_name}</h3>
                                        <p className="text-xs text-muted-foreground">{person.characters.name} ・ Lv.{person.level}</p>
                                        {person.is_active && <p className="text-xs font-medium text-primary">アクティブ</p>}
                                    </div>
                                </div>
                                <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
                                    <dt>成長XP</dt><dd className="text-right tabular-nums">{formatXp(person.growth_xp)} / {formatXp(person.xp_cap)}</dd>
                                    <dt>累計獲得XP</dt><dd className="text-right tabular-nums">{formatXp(person.lifetime_xp)}</dd>
                                    <dt>受け取ったXP</dt><dd className="text-right tabular-nums">{formatXp(person.received_xp)}</dd>
                                    <dt>余剰XP</dt><dd className="text-right tabular-nums">{formatXp(person.overflow_xp)}</dd>
                                </dl>
                                <div className="mt-auto flex flex-wrap gap-2">
                                    {!person.is_active && <Button variant="outline" size="sm" disabled={busy || hasOpenTask}
                                        aria-label={`${person.given_name}をアクティブにする`}
                                        onClick={() => submit({ kind: "switch", active: { id: active.id, version: active.version },
                                            target: { id: person.id, version: person.version } })}>アクティブにする</Button>}
                                    {canTransfer && <Button variant="outline" size="sm" disabled={busy}
                                        aria-label={`${person.given_name}の余剰XPを渡す`}
                                        onClick={() => { setDonorId(person.id); setRecipientId(null); setAmountInput(""); setErrorMessage(""); setPanel("transfer"); }}>余剰XPを渡す</Button>}
                                </div>
                            </li>
                        );
                    })}
                </ol>
            </CardContent>

            <Dialog open={panel === "acquire"} onOpenChange={open => { if (!open) closePanel(); }}>
                <DialogContent className="max-h-[90dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>新しい仲間を迎える</DialogTitle>
                        <DialogDescription>仲間にしたいキャラクターを選び、名前をつけてください。同じ種類も選べます。</DialogDescription>
                    </DialogHeader>
                    <div className="px-3"><CharacterPickCarousel ref={carousel} characters={catalog}/></div>
                    <form className="flex flex-col gap-4" onSubmit={event => {
                        event.preventDefault();
                        const catalogId = carousel.current?.getPickedCharacterId();
                        if (catalogId && name.trim()) void submit({ kind: "acquire", active: { id: active.id, version: active.version }, catalogId, name: name.trim() });
                    }}>
                        <Field><FieldLabel htmlFor="roster-name">キャラクターの名前</FieldLabel>
                            <Input id="roster-name" value={name} maxLength={160} onChange={event => setName(event.target.value)} disabled={busy} required/>
                        </Field>
                        {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={closePanel} disabled={busy}>キャンセル</Button>
                            <Button type="submit" disabled={busy || !name.trim()}>迎える</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={panel === "transfer"} onOpenChange={open => { if (!open) closePanel(); }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>余剰XPを渡す</DialogTitle>
                        <DialogDescription>{donor?.given_name}の余剰XP：{formatXp(donor?.overflow_xp ?? 0)} XP。受け取り先の成長上限を超える分は手元に残ります。</DialogDescription>
                    </DialogHeader>
                    <form className="flex flex-col gap-4" onSubmit={event => {
                        event.preventDefault();
                        if (donor && recipient && transferred > 0) void submit({ kind: "transfer",
                            donor: { id: donor.id, version: donor.version }, recipient: { id: recipient.id, version: recipient.version }, amount });
                    }}>
                        <Field>
                            <FieldLabel htmlFor="roster-recipient">受け取るキャラクター</FieldLabel>
                            <Select value={recipient?.id ?? null} onValueChange={setRecipientId} disabled={busy}>
                                <SelectTrigger id="roster-recipient"><SelectValue>{recipient?.given_name ?? "選択してください"}</SelectValue></SelectTrigger>
                                <SelectContent alignItemWithTrigger={false}>
                                    {recipients.map(person => <SelectItem key={person.id} value={person.id}>{person.given_name}（Lv.{person.level}）</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field><FieldLabel htmlFor="roster-xp-amount">渡したいXP</FieldLabel>
                            <Input id="roster-xp-amount" type="number" min={1} max={2147483647} step={1} value={amountInput}
                                onChange={event => setAmountInput(event.target.value)} disabled={busy} required/>
                        </Field>
                        {preview && recipient && <p role="status" className="rounded-lg bg-muted px-3 py-2 text-sm">
                            {formatXp(transferred)} XPを渡すと Lv.{recipient.level} → Lv.{preview.levelAfter}（成長XP {formatXp(preview.after)}）になります。
                        </p>}
                        {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={closePanel} disabled={busy}>キャンセル</Button>
                            <Button type="submit" disabled={busy || transferred === 0}>渡す</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </Card>
    );
}
