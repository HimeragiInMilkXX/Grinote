"use client"

import RiveCharacter, { RiveCharacterHandle } from '@/components/rive/rive-character';
import { useEffect, useRef, useState } from 'react'
import { useSetAtom } from 'jotai';
import { toast } from 'sonner';
import { BookOpen, Compass, History, Mail, Users } from 'lucide-react';
import CharacterXPBar, { CharacterXPBarHandle } from '../character-xp-bar';
import CharacterGrowthStep from '../character-growth-step';
import TrapeziumPanel, { ProjectScene } from '@/components/layout/trapezium-panel';
import { useTutorialStep } from '@/hooks/useTutorialStep';
import { useDoubleClickSkip } from '@/hooks/use-double-click-skip';
import { inventoryVersionAtom } from '@/atoms/inventory_atoms';
import { activeCharacterOf, CHARACTER_LEVEL_CAP } from '@/lib/character/roster';
import { watermarkOffset } from '@/lib/character/roster-geometry';
import { buildLevelCurve, DEFAULT_RIVE_STAGE_LEVELS, getLevelState } from '@/lib/character/level';
import { consumeEnhancement, feedItem, getInventoryView } from '@/lib/inventory/actions';
import type { InventoryView } from '@/lib/inventory/data';
import type { FoodCategory } from '@/lib/inventory/catalog';
import type { FeedRequest } from '@/lib/inventory/feeding';
import { FeedDialog, QuantityDialog, type FeedTarget } from '@/components/inventory/feed-dialogs';
import { EnhancementDialog } from '@/components/inventory/enhancement-dialog';
import { DiscoveriesDialog, RecipeBookDialog } from '@/components/inventory/book-dialogs';
import { HistorySheet } from '@/components/inventory/history-sheet';
import { MailboxDialog } from '@/components/inventory/mailbox-dialog';
import { cn } from '@/lib/utils';
import CharacterRosterManager from './character-roster-manager';
import ResourcePanel from './resource-panel';

/** The 1920×1080 artwork: the watermark's right end (x = 1302px) and top (y = 204px). */
const WATERMARK_RIGHT_VW = 67.8;
const WATERMARK_TOP_DVH = 18.9;

const SECTION_HEADING = "self-end text-[clamp(1.1rem,1.25vw,1.5rem)] leading-[1.2] font-extralight whitespace-nowrap text-white";
const HEADER_BUTTON = "relative flex h-[clamp(2.25rem,min(4.54dvh,3.2vw),3.0625rem)] shrink-0 cursor-pointer items-center justify-center gap-[clamp(.4rem,.52vw,.625rem)] bg-surface-row text-[clamp(.8rem,.83vw,1rem)] text-white outline-none transition-colors hover:bg-surface-control focus-visible:ring-2 focus-visible:ring-teal";

const CharacterTrainingDisplay = ( { project, initialView, catalog, hasOpenTask }: {
    project: Project;
    initialView: InventoryView;
    catalog: CharacterSummary[];
    hasOpenTask: boolean;
}) => {

    // For onboarding
    const completeTutorialStep = useTutorialStep( project.id );

    const riveCharacterRef = useRef<RiveCharacterHandle>(null);
    const characterXPBarRef = useRef<CharacterXPBarHandle>(null);
    const bumpVersion = useSetAtom( inventoryVersionAtom );

    const [ view, setView ] = useState( initialView );
    const [ busy, setBusy ] = useState( false );
    const activeCharacter = activeCharacterOf(view.roster);

    const [ level, setLevel ] = useState( activeCharacter.level );
    const [ animating, setAnimating ] = useState( false );
    const [ skipToken, setSkipToken ] = useState( 0 );

    const [ feedTarget, setFeedTarget ] = useState<FeedTarget | null>( null );
    const [ customRequest, setCustomRequest ] = useState<Omit<FeedRequest, "quantity"> | null>( null );
    const [ enhancementKey, setEnhancementKey ] = useState<string | null>( null );
    const [ panel, setPanel ] = useState<"recipes" | "discoveries" | "history" | "mailbox" | "roster" | null>( null );

    // two quick clicks anywhere skip a running XP / level-up animation (docs/ui-migration.md Q105)
    useDoubleClickSkip( animating, () => characterXPBarRef.current?.skip() );

    const oneTimeRef = useRef(0);

    useEffect( () => {

        if( oneTimeRef.current != 0 ) return;
        oneTimeRef.current = 1;

        // the last tutorial step also gives the starter pack: reload the inventory afterwards
        completeTutorialStep( 4 ).then( done => {
            if( !done ) return;
            getInventoryView( project.id ).then( setView ).catch( () => {} );
            bumpVersion( v => v + 1 );
        }).catch( () => {} );

    }, [project.id])

    const { state, prefs } = view;

    function applyRosterView(next: InventoryView) {
        const nextActive = activeCharacterOf(next.roster);
        setView(next);
        if (nextActive.id !== activeCharacter.id) {
            setLevel(nextActive.level);
            setAnimating(false);
            setFeedTarget(null);
            setCustomRequest(null);
            setPanel(null);
        } else if (Number(nextActive.growth_xp) !== Number(activeCharacter.growth_xp)) {
            characterXPBarRef.current?.setTotalXp(Number(nextActive.growth_xp));
        }
        bumpVersion(value => value + 1);
    }

    async function feed( req: FeedRequest ) {

        if (busy) return;
        setBusy( true );
        let res: Awaited<ReturnType<typeof feedItem>>;
        try {
            res = await feedItem( project.id, req, activeCharacter.id );
        } catch {
            toast.error("食べさせた結果を確認できませんでした。");
            return;
        } finally {
            setBusy(false);
        }

        if (res.view && activeCharacterOf(res.view.roster).id !== activeCharacter.id) {
            applyRosterView(res.view);
            if (!res.ok) toast.error(res.message);
            return;
        }
        if( res.view ) setView( res.view );
        bumpVersion( v => v + 1 );

        if( !res.ok ) { toast.error( res.message ); return; }

        setFeedTarget( null );
        setCustomRequest( null );

        if( res.feed.xp ) {
            const { before, after } = res.feed.xp;
            if( after > before ) {
                const plan = characterXPBarRef.current?.playXpGain( after - before );
                // Another tab may already have awarded XP. Reconcile with the committed roster total.
                if( plan && plan.before.totalXp !== before ) characterXPBarRef.current?.setTotalXp( after );
            } else {
                characterXPBarRef.current?.setTotalXp( after );
            }
        }

        riveCharacterRef.current?.react( res.feed.reaction );
        toast.success( `+${res.feed.xpGained} XP`, { description: res.feed.units.length > 1 ? `${res.feed.units.length}個 食べました` : undefined } );

    }

    async function useItem( key: string, category?: FoodCategory ) {

        setBusy( true );
        const res = await consumeEnhancement( project.id, key, category );
        setBusy( false );

        if( res.view ) setView( res.view );
        bumpVersion( v => v + 1 );

        if( !res.ok ) { toast.error( res.message ); return; }

        setEnhancementKey( null );
        riveCharacterRef.current?.react( "flexing" );
        toast.success( res.summary );

    }

    const onMouseDown = () => riveCharacterRef.current?.react( Math.random() < 0.5 ? "happy" : "encouraged" );

    // 現時点の数値: from the saved XP of the active character
    const levelState = getLevelState( Number( activeCharacter.growth_xp ) || 0, buildLevelCurve( activeCharacter.characters.growth_step ) );
    const capped = levelState.level >= CHARACTER_LEVEL_CAP;
    const xpToNext = Math.max( 0, Math.ceil( levelState.xpForNextLevel - levelState.xpIntoLevel ) );
    const stageLevels = ( activeCharacter.characters.rive_stage_levels?.length ? [ ...activeCharacter.characters.rive_stage_levels ] : [ ...DEFAULT_RIVE_STAGE_LEVELS ] ).sort( ( a, b ) => a - b );
    const nextStageLevel = stageLevels.find( lv => lv > levelState.level );

    const catalogName = activeCharacter.characters.name;
    const slotIndex = Math.max( 0, ( activeCharacter.slot || 1 ) - 1 );
    const offset = watermarkOffset( slotIndex );

    return (
      <ProjectScene>

        {/* the catalog name, big and faint; it follows the glowing piece (Figma "AXIOS") */}
        <p aria-hidden
            className="pointer-events-none absolute z-0 leading-[1.21] font-black tracking-[.03em] whitespace-nowrap text-white/14 select-none transition-[translate] duration-350 ease-out [text-shadow:.73vw_.63vw_.21vw_#00000014] motion-reduce:transition-none"
            style={{
                left: `${WATERMARK_RIGHT_VW}vw`,
                top: `${WATERMARK_TOP_DVH}dvh`,
                fontSize: `min(11.25vw, ${45 / Math.max( 1, [ ...catalogName ].length )}vw)`,
                translate: `calc(-100% + ${offset.x}vw) ${offset.y}dvh`,
            }}>
            {catalogName}
        </p>

        {/* left: the character with level, growth stages */}
        <section aria-label="キャラクター" className="absolute inset-y-0 left-[14.1vw] z-1 flex w-[37.8vw] flex-col items-center justify-center">

            <RiveCharacter key={`rive-${activeCharacter.id}`} character={activeCharacter.characters} level={level} animating={animating} skipToken={skipToken}
                ref={riveCharacterRef} className="size-[min(52dvh,37.8vw)] -my-[2dvh] cursor-pointer" onMouseDown={onMouseDown}/>

            <h2 className="mt-[3.8dvh] text-center text-[clamp(1.75rem,3.33vw,4rem)] leading-tight font-normal text-white">
                {catalogName} ー <span className="font-black text-teal">{ activeCharacter.given_name }</span>
            </h2>

            <div className="mt-[3.9dvh] w-[min(30.9vw,60dvh)]">
                <CharacterXPBar key={`xp-${activeCharacter.id}`} ref={characterXPBarRef} appearance="figma" growth_step={activeCharacter.characters.growth_step} initTotalXp={Number(activeCharacter.growth_xp)}
                    onDisplayLevelChange={setLevel} onAnimatingChange={setAnimating} onSkip={() => setSkipToken( t => t + 1 )}
                    onLevelUp={() => riveCharacterRef.current?.fireSuccess()}/>
            </div>

            <CharacterGrowthStep className="mt-[3.7dvh]" growth_step={activeCharacter.characters.growth_step}/>

        </section>

        {/* right: the diagonal panel */}
        <TrapeziumPanel shape="wide" contentClassName="flex flex-col items-end gap-[3.9dvh] pt-[13.2dvh] pr-[5vw] pb-[3dvh] pl-[2.9vw]">

            <header className="flex flex-col items-end gap-[3dvh]">

                <h1 className="text-[clamp(1.75rem,2.5vw,3rem)] leading-tight font-medium whitespace-nowrap text-white">
                    <span className="text-teal">{ activeCharacter.given_name }</span>・育成
                </h1>

                <div className="flex max-w-full flex-wrap items-start justify-end gap-[clamp(.5rem,.99vw,1.2rem)]">

                    <button type="button" className={cn( HEADER_BUTTON, "px-[clamp(.75rem,1.45vw,1.75rem)]" )} onClick={() => setPanel( "recipes" )}>
                        <BookOpen aria-hidden className="size-[clamp(1.1rem,1.25vw,1.5rem)]"/> レシピ帳
                    </button>

                    <button type="button" className={cn( HEADER_BUTTON, "px-[clamp(.75rem,1.45vw,1.75rem)]" )} onClick={() => setPanel( "discoveries" )}>
                        <Compass aria-hidden className="size-[clamp(1.1rem,1.25vw,1.5rem)]"/> 発見
                    </button>

                    <button type="button" aria-label="アイテム履歴" title="アイテム履歴" className={cn( HEADER_BUTTON, "aspect-square" )} onClick={() => setPanel( "history" )}>
                        <History aria-hidden className="size-[clamp(1.1rem,1.35vw,1.6rem)]"/>
                    </button>

                    <button type="button" aria-label={`郵便箱${view.mailbox.length ? `（${view.mailbox.length}件）` : ""}`} title="郵便箱" className={cn( HEADER_BUTTON, "aspect-square" )} onClick={() => setPanel( "mailbox" )}>
                        <Mail aria-hidden className="size-[clamp(1.1rem,1.35vw,1.6rem)]"/>
                        { view.mailbox.length > 0 && <span className="absolute -top-[3px] -right-[11px] flex min-w-4 items-center justify-center rounded-full bg-destructive px-1.5 py-0.5 text-[10px] leading-none font-bold text-white">{view.mailbox.length}</span> }
                    </button>

                    <button type="button" aria-label="仲間" title="仲間" className={cn( HEADER_BUTTON, "aspect-square" )} onClick={() => setPanel( "roster" )}>
                        <Users aria-hidden className="size-[clamp(1.1rem,1.35vw,1.6rem)]"/>
                    </button>

                </div>

            </header>

            <section aria-label="現時点の数値" className="flex w-full flex-col items-end gap-[3.4dvh]">

                <h2 className={SECTION_HEADING}>ー 現時点の数値</h2>

                <div className="flex w-full gap-[1vw]">

                    <p className="flex h-[5.65dvh] min-h-12 flex-1 items-center justify-center bg-surface-row px-2 text-center text-[clamp(.75rem,.83vw,1rem)] text-white">
                        { capped ? <span>レベル<span className="font-semibold text-teal">上限</span></span> : <span>次のレベルまで：<span className="font-semibold text-teal">{xpToNext}XP</span></span> }
                    </p>

                    <p className="flex h-[5.65dvh] min-h-12 flex-1 items-center justify-center bg-surface-row px-2 text-center text-[clamp(.75rem,.83vw,1rem)] text-white">
                        { nextStageLevel === undefined
                            ? <span className="font-semibold text-teal">最終形態</span>
                            : <span>進化まで：<span className="font-semibold text-teal">{nextStageLevel - levelState.level}レベル</span></span> }
                    </p>

                </div>

            </section>

            <ResourcePanel view={view} onFeed={setFeedTarget} onEnhancement={setEnhancementKey}/>

        </TrapeziumPanel>

        <CharacterRosterManager view={view} catalog={catalog} hasOpenTask={hasOpenTask} busy={busy} setBusy={setBusy} onChanged={applyRosterView}
            sheetOpen={panel === "roster"} onSheetOpenChange={open => setPanel( open ? "roster" : null )}/>

        <FeedDialog target={feedTarget} state={state} prefs={prefs} busy={busy}
            onClose={() => setFeedTarget( null )} onFeed={feed}
            onCustom={req => { setFeedTarget( null ); setPanel( null ); setCustomRequest( req ); }}/>
        <QuantityDialog request={customRequest} state={state} prefs={prefs} busy={busy} onClose={() => setCustomRequest( null )} onFeed={feed}/>
        <EnhancementDialog itemKey={enhancementKey} state={state} streak={view.streak} restoreAmounts={view.restoreAmounts} busy={busy}
            onClose={() => setEnhancementKey( null )} onUse={useItem}/>
        <RecipeBookDialog open={panel === "recipes"} onOpenChange={o => setPanel( o ? "recipes" : null )} state={state} prefs={prefs} busy={busy}
            onFeed={feed} onCustom={req => { setPanel( null ); setCustomRequest( req ); }}/>
        <DiscoveriesDialog open={panel === "discoveries"} onOpenChange={o => setPanel( o ? "discoveries" : null )} state={state}/>
        <HistorySheet open={panel === "history"} onOpenChange={o => setPanel( o ? "history" : null )} history={view.history}/>
        <MailboxDialog projectId={project.id} open={panel === "mailbox"} onOpenChange={o => setPanel( o ? "mailbox" : null )}
            items={view.mailbox} state={state} prefs={prefs} onClaimed={setView}/>

      </ProjectScene>
    )

}

export default CharacterTrainingDisplay
