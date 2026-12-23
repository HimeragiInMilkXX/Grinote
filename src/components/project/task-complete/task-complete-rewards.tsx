"use client";

import { useEffect, useRef, useState } from "react";
import { useSetAtom } from "jotai";
import { rewardChoicesPendingAtom } from "@/atoms/inventory_atoms";
import { ChevronLeft, ChevronRight, EllipsisVertical, Inbox, Sparkles } from "lucide-react";
import { MailboxDialog } from "@/components/inventory/mailbox-dialog";
import LootChip, { type LootChipTone } from "@/components/inventory/loot-chip";
import RewardBreakdownDialog from "@/components/project/task-complete/reward-breakdown-dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { itemName, type ItemKind } from "@/lib/inventory/catalog";
import type { InventoryView } from "@/lib/inventory/data";
import { LOOT_SOURCE_LABEL, type ResolvedGrant, type TaskLoot } from "@/lib/inventory/loot";
import type { TaskRewardBreakdown } from "@/lib/rewards/breakdown";
import { cn } from "@/lib/utils";

/** Delay so the XP animation plays before the choices cover it. */
const REWARD_CHOICES_DELAY_MS = 2500;

const pct = ( x: number ) => `${Math.round( x * 100 )}%`;

type Group = { key: string; kind: ItemKind; itemKey: string; quantity: number; label?: string; tone: LootChipTone; dimmed: boolean; details: string[] };

/** What a grant says about itself (the details of the tooltip). */
function grantDetails( g: ResolvedGrant ): string[] {

    const lines: string[] = [ LOOT_SOURCE_LABEL[ g.source ] ];

    if( g.roll ) lines.push( g.kind === "food" ? `好物の確率 ${pct( g.roll.chance )} → ${g.roll.hit ? "好物！" : "ふつう/苦手"}` : `レシピに合う確率 ${pct( g.roll.chance )} → ${g.roll.hit ? "当たり！" : "ランダム"}` );
    else if( g.milestone ) lines.push( g.source.startsWith( "streak" ) || g.source === "duplicate_discovery" ? `連続${g.milestone}日` : `今日${g.milestone}タスク目` );

    switch( g.outcome ) {
        case "unlocked": lines.push( "新しく覚えた！" ); break;
        case "converted_xp": lines.push( `すでに持っているので +${g.xp} XP に変換` ); break;
        case "converted_enhancement": lines.push( "すでに持っている発見なので、強化アイテムに変換" ); break;
        case "overflow": lines.push( `所持上限なので、郵便箱で好きな食べ物を${g.picks}つ選べます` ); break;
        case "added_locked": lines.push( "対応する発見がまだないので、今は使えません（保管）" ); break;
    }

    return lines;

}

/** Same item → one chip with the count (foods repeat). */
function groupGrants( grants: readonly ResolvedGrant[] ): Group[] {

    const groups = new Map<string, Group>();

    for( const g of grants ) {

        const id = `${g.kind}:${g.key}:${g.outcome}`;
        const hit = g.kind === "food" && g.roll?.hit;
        const existing = groups.get( id );

        if( existing ) {
            existing.quantity += 1;
            existing.details.push( ...grantDetails( g ).slice( 0, 2 ) );
            continue;
        }

        groups.set( id, {
            key: id,
            kind: g.kind,
            itemKey: g.key,
            quantity: 1,
            label: g.outcome === "unlocked" ? "新規" : g.outcome === "converted_xp" ? `+${g.xp}XP` : g.outcome === "added_locked" ? "未発見" : g.kind === "food" ? ( hit ? "好物" : "ふつう" ) : undefined,
            tone: g.outcome === "unlocked" || hit ? "teal" : g.outcome === "added_locked" ? "muted" : g.outcome === "overflow" || g.outcome === "converted_xp" || g.outcome === "converted_enhancement" ? "amber" : "muted",
            dimmed: g.outcome === "added_locked",
            details: grantDetails( g ),
        } );

    }

    return [ ...groups.values() ];

}

const SCROLL_STEP = 262;

interface Props {
    projectId: string;
    recordId: number;
    breakdown: TaskRewardBreakdown | null;
    /** XP of this task including bonus XP (0 for records before the reward engine: `legacyXp` is shown) */
    xp: number;
    loot: TaskLoot | null;
    view: InventoryView | null;
    /** First visit: open the choice dialog by itself when this task left choices. */
    autoOpen: boolean;
}

/**
 * Figma `Scroll / ResourceRewards`: one horizontally scrolling row with the XP chip first, then every item the task gave.
 * Hovering a chip tells why; the ⋮ of the XP chip opens the full XP calculation. Choices that need a pick stay in the mailbox.
 */
export default function TaskCompleteRewards( { projectId, recordId, breakdown, xp, loot, view: initialView, autoOpen }: Props ) {

    const [ view, setView ] = useState( initialView );
    const pending = view?.mailbox.filter( m => m.record_id === recordId ) ?? [];
    const [ mailboxOpen, setMailboxOpenState ] = useState( false );
    const [ breakdownOpen, setBreakdownOpen ] = useState( false );
    const setChoicesPending = useSetAtom( rewardChoicesPendingAtom );

    const setMailboxOpen = ( value: boolean ) => {
        setMailboxOpenState( value );
        if( !value ) setChoicesPending( false );
    };

    // First visit: open the choices after the XP animation; the next-action popup waits for them
    useEffect( () => {

        if( !autoOpen || pending.length === 0 ) return;

        setChoicesPending( true );
        const timer = setTimeout( () => setMailboxOpenState( true ), REWARD_CHOICES_DELAY_MS );

        return () => { clearTimeout( timer ); setChoicesPending( false ); };

    }, [] );

    // every choice claimed (the dialog disappears): let the next-action popup open
    useEffect( () => { if( pending.length === 0 ) setChoicesPending( false ); }, [ pending.length ] );

    // the arrows only show where there is more to scroll to
    const row = useRef<HTMLDivElement>( null );
    const [ edges, setEdges ] = useState( { start: false, end: false } );

    const measure = () => {
        const el = row.current;
        if( !el ) return;
        const start = el.scrollLeft > 4;
        const end = el.scrollWidth - el.clientWidth - el.scrollLeft > 4;
        setEdges( prev => prev.start === start && prev.end === end ? prev : { start, end } );
    };

    const groups = loot ? groupGrants( loot.grants ) : [];

    // measure again when the row changes (items, the mailbox chip) and with the window
    useEffect( () => {
        measure();
        window.addEventListener( "resize", measure );
        return () => window.removeEventListener( "resize", measure );
    }, [ groups.length, pending.length ] );

    return (
        <div className="relative w-full">

            <div ref={row} onScroll={measure} tabIndex={0} aria-label="リソース報酬" className="flex h-[61px] items-center gap-2.5 overflow-x-auto overflow-y-clip outline-none [scrollbar-width:none] focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-scrollbar]:hidden">

                {/* XP */}
                <Tooltip>
                    <TooltipTrigger render={ <div className="flex h-[61px] w-[252px] shrink-0 items-center justify-center gap-2 bg-teal pr-3 pl-4 text-white" tabIndex={0}/> }>
                        <Sparkles aria-hidden className="size-5 shrink-0"/>
                        <span className="text-base font-semibold whitespace-nowrap tabular-nums">経験値 +{xp}</span>
                        { breakdown && (
                            <button type="button" aria-label="獲得XPの内訳を見る" onClick={ () => setBreakdownOpen( true ) }
                                className="flex h-8 w-6 cursor-pointer items-center justify-center rounded text-white outline-none hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-white/60">
                                <EllipsisVertical className="size-4"/>
                            </button>
                        ) }
                    </TooltipTrigger>
                    <TooltipContent>
                        { breakdown
                            ? <>基礎 {breakdown.config.baseXp} XP → 獲得 {xp} XP{ breakdown.after.level > breakdown.before.level && `（Lv.${breakdown.before.level} → Lv.${breakdown.after.level}）` }<br/>⋮ で計算の内訳を見られます</>
                            : "この記録は旧方式で計算されました" }
                    </TooltipContent>
                </Tooltip>

                {/* items */}
                { groups.map( g => (
                    <Tooltip key={g.key}>
                        <TooltipTrigger render={ <div className="shrink-0" tabIndex={0}/> }>
                            <LootChip kind={g.kind} itemKey={g.itemKey} name={itemName( g.kind, g.itemKey )} quantity={g.quantity} label={g.label} tone={g.tone} dimmed={g.dimmed}/>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                            { [ ...new Set( g.details ) ].map( ( line, i ) => <span key={i} className="block">{line}</span> ) }
                        </TooltipContent>
                    </Tooltip>
                ) ) }

                {/* choices that need a pick (also in the mailbox of the character page) */}
                { pending.length > 0 && view && (
                    <button type="button" onClick={ () => setMailboxOpen( true ) } className="flex h-[61px] w-[252px] shrink-0 cursor-pointer items-center gap-3 border border-warning/60 bg-surface-row px-4 text-left text-white outline-none hover:bg-surface-control focus-visible:ring-3 focus-visible:ring-ring/50">
                        <span className="flex size-[34px] shrink-0 items-center justify-center bg-selected text-warning"><Inbox className="size-5"/></span>
                        <span className="flex min-w-0 flex-col leading-tight">
                            <span className="truncate text-[15px] font-medium">選べる報酬</span>
                            <span className="text-xs text-warning">選んで受け取る（{pending.length}）</span>
                        </span>
                    </button>
                ) }

                { !loot && <span className="shrink-0 px-2 text-xs text-white/55">アイテム報酬の記録がありません（旧バージョン）</span> }

            </div>

            { edges.start && (
                <button type="button" aria-label="前へ" onClick={ () => row.current?.scrollBy( { left: -SCROLL_STEP, behavior: "smooth" } ) } className="absolute top-1/2 left-1 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-dark/85 text-white outline-none hover:bg-dark focus-visible:ring-3 focus-visible:ring-ring/50"><ChevronLeft className="size-5"/></button>
            ) }
            { edges.end && (
                <button type="button" aria-label="次へ" onClick={ () => row.current?.scrollBy( { left: SCROLL_STEP, behavior: "smooth" } ) } className={cn( "absolute top-1/2 right-1 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-dark/85 text-white outline-none hover:bg-dark focus-visible:ring-3 focus-visible:ring-ring/50" )}><ChevronRight className="size-5"/></button>
            ) }

            { breakdown && <RewardBreakdownDialog breakdown={breakdown} open={breakdownOpen} onOpenChange={setBreakdownOpen}/> }

            { pending.length > 0 && view && (
                <MailboxDialog projectId={projectId} open={mailboxOpen} onOpenChange={setMailboxOpen} items={pending}
                    state={view.state} prefs={view.prefs} onClaimed={setView}
                    title="選べる報酬"
                    description="このタスクで手に入った、選んで受け取る報酬です。あとで選ぶ場合は閉じてください（キャラクター画面の郵便箱に残ります）。"/>
            ) }

        </div>
    );

}
