"use client"

import RiveCharacter, { RiveCharacterHandle } from '@/components/rive/rive-character';
import { useEffect, useRef, useState } from 'react'
import { useSetAtom } from 'jotai';
import { toast } from 'sonner';
import { BookOpen, Compass, Flame, History, Inbox, ListChecks } from 'lucide-react';
import CharacterXPBar, { CharacterXPBarHandle } from '../character-xp-bar';
import CharacterGrowthStep from '../character-growth-step';
import { Button } from '@/components/ui/button';
import { useTutorialStep } from '@/hooks/useTutorialStep';
import { inventoryVersionAtom } from '@/atoms/inventory_atoms';
import { buildLevelCurve, getLevelState } from '@/lib/character/level';
import { consumeEnhancement, feedItem, getInventoryView } from '@/lib/inventory/actions';
import type { InventoryView } from '@/lib/inventory/data';
import { activeEffects, discoveryNameFor, enhancementBlock } from '@/lib/inventory/effects';
import { DISCOVERIES, ENHANCEMENTS, FOOD_CATEGORIES, FOODS, INGREDIENTS, RARITY_LABEL, RECIPES, recipesUsing, type FoodCategory } from '@/lib/inventory/catalog';
import { INVENTORY_CONFIG } from '@/lib/inventory/config';
import { previewNextUnit, recommendedRecipe, type FeedRequest } from '@/lib/inventory/feeding';
import { INVENTORY_ERROR_MESSAGES } from '@/lib/inventory/errors';
import { PREFERENCE_LABEL, preferenceOf, quantityOf } from '@/lib/inventory/state';
import { ItemTile, PREFERENCE_BADGE } from '@/components/inventory/item-tile';
import { SaturationStrip } from '@/components/inventory/saturation-strip';
import { ActiveEffects } from '@/components/inventory/active-effects';
import { FeedDialog, QuantityDialog, type FeedTarget } from '@/components/inventory/feed-dialogs';
import { EnhancementDialog } from '@/components/inventory/enhancement-dialog';
import { DiscoveriesDialog, RecipeBookDialog } from '@/components/inventory/book-dialogs';
import { HistorySheet } from '@/components/inventory/history-sheet';
import { MailboxDialog } from '@/components/inventory/mailbox-dialog';

const CharacterTrainingDisplay = ( { project, initialView }: { project: Project; initialView: InventoryView }) => {

    // For onboarding
    const completeTutorialStep = useTutorialStep( project.id );

    const riveCharacterRef = useRef<RiveCharacterHandle>(null);
    const characterXPBarRef = useRef<CharacterXPBarHandle>(null);
    const bumpVersion = useSetAtom( inventoryVersionAtom );

    const [ view, setView ] = useState( initialView );
    const [ busy, setBusy ] = useState( false );

    const [ level, setLevel ] = useState( () => getLevelState( project.character_xp, buildLevelCurve( project.characters?.growth_step ) ).level );
    const [ animating, setAnimating ] = useState( false );
    const [ skipToken, setSkipToken ] = useState( 0 );

    const [ feedTarget, setFeedTarget ] = useState<FeedTarget | null>( null );
    const [ customRequest, setCustomRequest ] = useState<Omit<FeedRequest, "quantity"> | null>( null );
    const [ enhancementKey, setEnhancementKey ] = useState<string | null>( null );
    const [ panel, setPanel ] = useState<"recipes" | "discoveries" | "history" | "mailbox" | null>( null );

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
    const now = new Date( view.now );

    async function feed( req: FeedRequest ) {

        setBusy( true );
        const res = await feedItem( project.id, req );
        setBusy( false );

        if( res.view ) setView( res.view );
        bumpVersion( v => v + 1 );

        if( !res.ok ) { toast.error( res.message ); return; }

        setFeedTarget( null );
        setCustomRequest( null );

        const plan = characterXPBarRef.current?.playXpGain( res.feed.xpGained );
        // XP changed elsewhere (another tab, a confirmed task): show the server's total instead
        if( plan && res.feed.xp && plan.before.totalXp !== res.feed.xp.before ) characterXPBarRef.current?.setTotalXp( res.feed.xp.after );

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

    const effects = activeEffects( state );

    return (
        <div className='flex flex-col gap-6 lg:flex-row lg:items-start'>

            {/* character */}
            <section className='flex flex-col gap-3 lg:w-[25vw] lg:shrink-0'>
                <RiveCharacter character={project.characters} level={level} animating={animating} skipToken={skipToken}
                    ref={riveCharacterRef} className="h-full cursor-pointer" onMouseDown={onMouseDown}/>

                <h2 className='font-bold text-2xl text-center'> { project.character_given_name } - { project.characters?.name } </h2>

                <CharacterXPBar ref={characterXPBarRef} growth_step={project.characters!.growth_step} initTotalXp={project.character_xp}
                    onDisplayLevelChange={setLevel} onAnimatingChange={setAnimating} onSkip={() => setSkipToken( t => t + 1 )}
                    onLevelUp={() => riveCharacterRef.current?.fireSuccess()}/>
                <CharacterGrowthStep growth_step={project.characters!.growth_step}/>

                <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2">
                        <Flame className="size-5 text-orange-500"/>
                        <span className="flex flex-col"><span className="text-xs text-muted-foreground">連続日数</span><b>{view.streak.effective}日{ view.streak.bonus > 0 && <span className="ml-1 text-xs font-normal text-emerald-700">（+{view.streak.bonus} 回復）</span> }</b></span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2">
                        <ListChecks className="size-5 text-sky-600"/>
                        <span className="flex flex-col"><span className="text-xs text-muted-foreground">今日の連続タスク</span><b>{view.dailyStreak}</b></span>
                    </div>
                </div>
            </section>

            {/* inventory */}
            <section className='flex min-w-0 grow flex-col gap-4'>

                <div className="flex flex-wrap items-center gap-2">
                    <h2 className="mr-auto text-xl font-bold">アイテム</h2>
                    <Button variant="outline" onClick={() => setPanel( "recipes" )}><BookOpen/> レシピ帳 <span className="text-muted-foreground">{state.recipes.length}/{RECIPES.length}</span></Button>
                    <Button variant="outline" onClick={() => setPanel( "discoveries" )}><Compass/> 発見 <span className="text-muted-foreground">{state.discoveries.length}/{DISCOVERIES.length}</span></Button>
                    <Button variant="outline" onClick={() => setPanel( "history" )}><History/> 履歴</Button>
                    <Button variant={ view.mailbox.length ? "default" : "outline" } className="relative" onClick={() => setPanel( "mailbox" )}>
                        <Inbox/> 郵便箱
                        { view.mailbox.length > 0 && <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-red-600 text-[11px] text-white">{view.mailbox.length}</span> }
                    </Button>
                </div>

                <SaturationStrip state={state} now={now}/>

                { effects.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                        <h3 className="text-sm font-semibold">発動中の効果</h3>
                        <ActiveEffects effects={effects}/>
                    </div>
                )}

                <div className="flex flex-col gap-1.5">
                    <h3 className="text-sm font-semibold">基本の食べ物 <span className="font-normal text-muted-foreground">（{FOODS.reduce( ( s, f ) => s + quantityOf( state, f.key ), 0 )}個）</span></h3>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                        { FOODS.map( f => {
                            const pref = preferenceOf( prefs, f.key );
                            const unit = previewNextUnit( state, { kind: "food", key: f.key }, prefs );
                            const recipe = recommendedRecipe( state, f.key, prefs );
                            return (
                                <ItemTile key={f.key} kind="food" itemKey={f.key} name={f.name} quantity={quantityOf( state, f.key )}
                                    badge={PREFERENCE_BADGE[pref]} onClick={() => setFeedTarget( { kind: "food", key: f.key } )}
                                    tooltip={<>
                                        <b>{f.name}（{PREFERENCE_LABEL[pref]}）</b>
                                        <span>{FOOD_CATEGORIES[f.category].icon} {FOOD_CATEGORIES[f.category].name} ・ 効率 {100 - state.saturation[f.category].value}%</span>
                                        <span>次の1個: +{unit?.xp ?? 0} XP{ unit?.effectUsed ? `（効果で${PREFERENCE_LABEL[unit.preference!]}扱い）` : "" }</span>
                                        { recipe && <span>おすすめ: {recipe.name}にすると +{previewNextUnit( state, { kind: "recipe", key: recipe.key }, prefs )?.xp} XP</span> }
                                        <span className="opacity-70">クリックで詳細・食べさせる</span>
                                    </>}/>
                            );
                        } ) }
                    </div>
                </div>

                <div className="flex flex-col gap-1.5">
                    <h3 className="text-sm font-semibold">補助食材 <span className="font-normal text-muted-foreground">（{INGREDIENTS.reduce( ( s, i ) => s + quantityOf( state, i.key ), 0 )}個）</span></h3>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                        { INGREDIENTS.map( ing => {
                            const recipes = recipesUsing( ing.key );
                            return (
                                <ItemTile key={ing.key} kind="ingredient" itemKey={ing.key} name={ing.name} quantity={quantityOf( state, ing.key )}
                                    onClick={() => setFeedTarget( { kind: "ingredient", key: ing.key } )}
                                    tooltip={<>
                                        <b>{ing.name}</b>
                                        <span>そのままだと +{INVENTORY_CONFIG.ingredientXp} XP のみ</span>
                                        <span>レシピ: {recipes.map( r => state.recipes.includes( r.key ) ? r.name : "？？？" ).join( "、" )}</span>
                                        <span className="opacity-70">レシピと組み合わせるのがおすすめ</span>
                                    </>}/>
                            );
                        } ) }
                    </div>
                </div>

                <div className="flex flex-col gap-1.5">
                    <h3 className="text-sm font-semibold">強化アイテム <span className="font-normal text-muted-foreground">（{ENHANCEMENTS.reduce( ( s, e ) => s + quantityOf( state, e.key ), 0 )}個）</span></h3>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                        { ENHANCEMENTS.map( e => {
                            const locked = !state.discoveries.includes( e.discovery );
                            const block = enhancementBlock( state, e.key, view.streak, { ignoreStock: true } );
                            return (
                                <ItemTile key={e.key} kind="enhancement" itemKey={e.key} name={e.name} quantity={quantityOf( state, e.key )} max={e.maxHold}
                                    locked={locked} badge={ e.rarity === "rare" ? { text: "レア", className: "bg-amber-100 text-amber-800" } : null }
                                    onClick={() => setEnhancementKey( e.key )}
                                    tooltip={<>
                                        <b>{e.name}（{RARITY_LABEL[e.rarity]}）</b>
                                        <span>{e.description}</span>
                                        { e.effect.kind === "streak_restore" && view.restoreAmounts[e.key] > 0 && <span>今使うと連続日数 +{view.restoreAmounts[e.key]}日</span> }
                                        { locked ? <span>必要な発見: {discoveryNameFor( e )}（未発見）</span>
                                            : block ? <span>{INVENTORY_ERROR_MESSAGES[block]}</span> : <span className="opacity-70">クリックで使う</span> }
                                    </>}/>
                            );
                        } ) }
                    </div>
                </div>

            </section>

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
        </div>
    )

}

export default CharacterTrainingDisplay
