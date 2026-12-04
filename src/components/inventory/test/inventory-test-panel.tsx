"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    DISCOVERIES, ENHANCEMENTS, FOOD_CATEGORIES, FOOD_CATEGORY_KEYS, FOODS, INGREDIENTS, RECIPES, itemImage,
    type FoodCategory,
} from "@/lib/inventory/catalog";
import { INVENTORY_CONFIG } from "@/lib/inventory/config";
import type { InventoryView } from "@/lib/inventory/data";
import { PREFERENCE_LABEL, preferenceOf, quantityOf } from "@/lib/inventory/state";
import {
    addTestMailbox, advanceTestClock, getTestView, resetTestInventory, setTestInventory, simulateTestTask,
    type TestInventoryPatch, type TestProject, type TestTaskInput, type TestTaskResult,
} from "@/lib/inventory/test-actions";
import { TaskLootCard } from "@/components/inventory/task-loot-card";
import { SaturationStrip } from "@/components/inventory/saturation-strip";
import { ActiveEffects } from "@/components/inventory/active-effects";
import { activeEffects } from "@/lib/inventory/effects";
import { cn } from "@/lib/utils";
import Link from "next/link";

type ActionResult = { ok: true; view: InventoryView } | { ok: false; message: string };

const num = ( v: string ) => ( v.trim() === "" ? 0 : Number( v ) );

export default function InventoryTestPanel( { projects }: { projects: TestProject[] } ) {

    const [ projectId, setProjectId ] = useState( projects[0]?.id ?? "" );
    const [ view, setView ] = useState<InventoryView | null>( null );
    const [ busy, setBusy ] = useState( false );

    useEffect( () => {
        if( !projectId ) return;
        setView( null );
        getTestView( projectId ).then( r => r.ok ? setView( r.view ) : toast.error( r.message ) );
    }, [ projectId ] );

    async function act( fn: () => Promise<ActionResult>, success?: string ) {
        setBusy( true );
        const res = await fn();
        setBusy( false );
        if( !res.ok ) { toast.error( res.message ); return false; }
        setView( res.view );
        if( success ) toast.success( success );
        return true;
    }

    if( !projects.length ) return <p>プロジェクトがありません。先にプロジェクトを作成してください。</p>;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">プロジェクト</span>
                <select className="h-9 rounded-md border bg-background px-2 text-sm" value={projectId} onChange={e => setProjectId( e.target.value )}>
                    { projects.map( p => <option key={p.id} value={p.id}>{p.name}（{p.character ?? "?"} Lv.{p.level}）</option> ) }
                </select>
                <Link className="text-sm text-primary underline" href={`/project/${projectId}/character`}>キャラクター画面を開く</Link>
                { view && <span className="ml-auto text-xs text-muted-foreground">XP {view.characterXp} ・ 連続 {view.streak.effective}日（実 {view.streak.current} / 途切れ {view.streak.lost}{ view.streak.bonus ? ` / 回復 +${view.streak.bonus}` : "" }） ・ 今日 {view.dailyStreak}タスク ・ 郵便箱 {view.mailbox.length}</span> }
            </div>

            { !view ? <p className="text-sm text-muted-foreground">読み込み中…</p> : (
                <Tabs defaultValue="items">
                    <TabsList>
                        <TabsTrigger value="items">アイテム</TabsTrigger>
                        <TabsTrigger value="books">レシピ・発見</TabsTrigger>
                        <TabsTrigger value="state">満腹度・効果・時間</TabsTrigger>
                        <TabsTrigger value="streak">連続日数</TabsTrigger>
                        <TabsTrigger value="task">タスク完了シミュレーション</TabsTrigger>
                        <TabsTrigger value="other">郵便箱・リセット</TabsTrigger>
                    </TabsList>

                    <TabsContent value="items"><ItemsEditor key={view.version} view={view} busy={busy} onSave={p => act( () => setTestInventory( projectId, p ), "保存しました" )}/></TabsContent>
                    <TabsContent value="books"><BooksEditor key={view.version} view={view} busy={busy} onSave={p => act( () => setTestInventory( projectId, p ), "保存しました" )}/></TabsContent>
                    <TabsContent value="state">
                        <StateEditor key={view.version} view={view} busy={busy}
                            onSave={p => act( () => setTestInventory( projectId, p ), "保存しました" )}
                            onAdvance={h => act( () => advanceTestClock( projectId, h ), `${h}時間進めました` )}/>
                    </TabsContent>
                    <TabsContent value="streak"><StreakEditor key={view.version} view={view} busy={busy} onSave={p => act( () => setTestInventory( projectId, p ), "保存しました" )}/></TabsContent>
                    <TabsContent value="task"><TaskSimulator view={view} projectId={projectId} busy={busy} setBusy={setBusy} onView={setView}/></TabsContent>
                    <TabsContent value="other">
                        <div className="flex flex-col gap-3 rounded-xl border p-4">
                            <div className="flex flex-wrap gap-2">
                                <Button disabled={busy} variant="outline" onClick={() => act( () => addTestMailbox( projectId, "pick_food", 1 ), "追加しました" )}>郵便箱: 食べ物1つ選択</Button>
                                <Button disabled={busy} variant="outline" onClick={() => act( () => addTestMailbox( projectId, "pick_food", 2 ), "追加しました" )}>郵便箱: 食べ物2つ選択</Button>
                                <Button disabled={busy} variant="outline" onClick={() => act( () => addTestMailbox( projectId, "pick_recipe_or_discovery", 1 ), "追加しました" )}>郵便箱: レシピか発見</Button>
                            </div>
                            <p className="text-xs text-muted-foreground">受け取りはキャラクター画面の郵便箱から行います。レシピも発見もすべて持っている場合は、食べ物2つの選択になります。</p>
                            <Button disabled={busy} variant="destructive" className="w-fit" onClick={() => {
                                if( window.confirm( "アイテム・レシピ・発見・効果・満腹度・未受け取りの郵便箱を空にします。XPと履歴は残ります。" ) )
                                    act( () => resetTestInventory( projectId ), "リセットしました" );
                            }}>インベントリをリセット</Button>
                        </div>
                    </TabsContent>
                </Tabs>
            ) }
        </div>
    );

}

function Qty( { kind, k, name, value, max, onChange, sub }: { kind: "food" | "ingredient" | "enhancement"; k: string; name: string; value: number; max?: number; onChange: ( n: number ) => void; sub?: string } ) {

    return (
        <label className="flex items-center gap-2 rounded-lg border p-2 text-xs">
            <Image src={itemImage( kind, k )} alt="" width={32} height={32}/>
            <span className="flex min-w-0 grow flex-col"><span className="truncate font-medium">{name}</span>{ sub && <span className="text-muted-foreground">{sub}</span> }</span>
            <Input type="number" min={0} max={max} className="h-8 w-16" value={value} onChange={e => onChange( Math.max( 0, num( e.target.value ) ) )}/>
        </label>
    );

}

function ItemsEditor( { view, busy, onSave }: { view: InventoryView; busy: boolean; onSave: ( p: TestInventoryPatch ) => void } ) {

    const all = [ ...FOODS, ...INGREDIENTS, ...ENHANCEMENTS ];
    const [ items, setItems ] = useState<Record<string, number>>( () => Object.fromEntries( all.map( i => [ i.key, quantityOf( view.state, i.key ) ] ) ) );
    const set = ( k: string ) => ( n: number ) => setItems( s => ( { ...s, [k]: n } ) );
    const fill = ( keys: string[], n: number ) => setItems( s => ( { ...s, ...Object.fromEntries( keys.map( k => [ k, n ] ) ) } ) );

    return (
        <div className="flex flex-col gap-3 rounded-xl border p-4">
            <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => fill( FOODS.map( f => f.key ), 5 )}>食べ物を全部5</Button>
                <Button size="sm" variant="outline" onClick={() => fill( INGREDIENTS.map( f => f.key ), 5 )}>食材を全部5</Button>
                <Button size="sm" variant="outline" onClick={() => setItems( s => ( { ...s, ...Object.fromEntries( ENHANCEMENTS.map( e => [ e.key, e.maxHold ] ) ) } ) )}>強化アイテムを上限まで</Button>
                <Button size="sm" variant="outline" onClick={() => fill( all.map( i => i.key ), 0 )}>全部0</Button>
            </div>
            <h3 className="text-sm font-semibold">基本の食べ物</h3>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                { FOODS.map( f => <Qty key={f.key} kind="food" k={f.key} name={f.name} sub={`${FOOD_CATEGORIES[f.category].name} ・ ${PREFERENCE_LABEL[preferenceOf( view.prefs, f.key )]}`} value={items[f.key]} onChange={set( f.key )}/> ) }
            </div>
            <h3 className="text-sm font-semibold">補助食材</h3>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                { INGREDIENTS.map( f => <Qty key={f.key} kind="ingredient" k={f.key} name={f.name} value={items[f.key]} onChange={set( f.key )}/> ) }
            </div>
            <h3 className="text-sm font-semibold">強化アイテム（上限を超えた値も保存できます）</h3>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                { ENHANCEMENTS.map( e => <Qty key={e.key} kind="enhancement" k={e.key} name={e.name} sub={`${e.rarity === "rare" ? "レア" : "スタンダード"} ・ 上限${e.maxHold}`} value={items[e.key]} onChange={set( e.key )}/> ) }
            </div>
            <Button disabled={busy} className="w-fit" onClick={() => onSave( { items } )}>保存</Button>
        </div>
    );

}

function BooksEditor( { view, busy, onSave }: { view: InventoryView; busy: boolean; onSave: ( p: TestInventoryPatch ) => void } ) {

    const [ recipes, setRecipes ] = useState( view.state.recipes );
    const [ discoveries, setDiscoveries ] = useState( view.state.discoveries );
    const toggle = ( list: string[], k: string, on: boolean ) => on ? [ ...new Set( [ ...list, k ] ) ] : list.filter( x => x !== k );

    return (
        <div className="flex flex-col gap-3 rounded-xl border p-4">
            <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => { setRecipes( RECIPES.map( r => r.key ) ); setDiscoveries( DISCOVERIES.map( d => d.key ) ); }}>全部覚える</Button>
                <Button size="sm" variant="outline" onClick={() => { setRecipes( [] ); setDiscoveries( [] ); }}>全部忘れる</Button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                    <h3 className="text-sm font-semibold">レシピ</h3>
                    { RECIPES.map( r => (
                        <label key={r.key} className="flex items-center gap-2 text-sm">
                            <Checkbox checked={recipes.includes( r.key )} onCheckedChange={c => setRecipes( l => toggle( l, r.key, !!c ) )}/>
                            <Image src={itemImage( "recipe", r.key )} alt="" width={24} height={24}/> {r.name} <span className="text-xs text-muted-foreground">+{Math.round( r.bonus * 100 )}%</span>
                        </label>
                    ) ) }
                </div>
                <div className="flex flex-col gap-1.5">
                    <h3 className="text-sm font-semibold">発見</h3>
                    { DISCOVERIES.map( d => (
                        <label key={d.key} className="flex items-center gap-2 text-sm">
                            <Checkbox checked={discoveries.includes( d.key )} onCheckedChange={c => setDiscoveries( l => toggle( l, d.key, !!c ) )}/>
                            <Image src={itemImage( "discovery", d.key )} alt="" width={24} height={24}/> {d.name}
                        </label>
                    ) ) }
                </div>
            </div>
            <Button disabled={busy} className="w-fit" onClick={() => onSave( { recipes, discoveries } )}>保存</Button>
        </div>
    );

}

function StateEditor( { view, busy, onSave, onAdvance }: { view: InventoryView; busy: boolean; onSave: ( p: TestInventoryPatch ) => void; onAdvance: ( hours: number ) => void } ) {

    const [ saturation, setSaturation ] = useState<Record<FoodCategory, number>>( () => Object.fromEntries( FOOD_CATEGORY_KEYS.map( c => [ c, view.state.saturation[c].value ] ) ) as Record<FoodCategory, number> );
    const [ effects, setEffects ] = useState<Record<string, number>>( () => Object.fromEntries( ENHANCEMENTS.filter( e => e.effect.kind === "task_xp_boost" || e.effect.kind === "preference_shift" ).map( e => [ e.key, view.state.effects[e.key]?.remaining ?? 0 ] ) ) );
    const [ timeBonus, setTimeBonus ] = useState( view.state.timeBonus );
    const [ hours, setHours ] = useState( 1 );

    return (
        <div className="flex flex-col gap-4 rounded-xl border p-4">
            <SaturationStrip state={view.state} now={new Date( view.now )}/>
            <ActiveEffects effects={activeEffects( view.state )}/>

            <div className="flex flex-col gap-1.5">
                <h3 className="text-sm font-semibold">満腹度（0〜{INVENTORY_CONFIG.saturationMax}）</h3>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                    { FOOD_CATEGORY_KEYS.map( c => (
                        <label key={c} className="flex items-center gap-2 text-sm">
                            <span className="w-24">{FOOD_CATEGORIES[c].icon} {FOOD_CATEGORIES[c].name}</span>
                            <Input type="number" min={0} max={INVENTORY_CONFIG.saturationMax} className="h-8 w-20" value={saturation[c]} onChange={e => setSaturation( s => ( { ...s, [c]: num( e.target.value ) } ) )}/>
                        </label>
                    ) ) }
                </div>
            </div>

            <div className="flex flex-col gap-1.5">
                <h3 className="text-sm font-semibold">発動中の効果（残り回数、0で解除）</h3>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                    { Object.keys( effects ).map( k => {
                        const e = ENHANCEMENTS.find( x => x.key === k )!;
                        return (
                            <label key={k} className="flex items-center gap-2 text-sm">
                                <Image src={itemImage( "enhancement", k )} alt="" width={24} height={24}/>
                                <span className="grow truncate">{e.name}</span>
                                <Input type="number" min={0} className="h-8 w-16" value={effects[k]} onChange={ev => setEffects( s => ( { ...s, [k]: num( ev.target.value ) } ) )}/>
                            </label>
                        );
                    } ) }
                </div>
            </div>

            <label className="flex items-center gap-2 text-sm">
                <span>時間ボーナスの貯まり（{INVENTORY_CONFIG.timeBonusPerChoice}で選択報酬）</span>
                <Input type="number" step="0.1" min={0} className="h-8 w-24" value={timeBonus} onChange={e => setTimeBonus( num( e.target.value ) )}/>
            </label>

            <Button disabled={busy} className="w-fit" onClick={() => onSave( { saturation, effects, timeBonus } )}>保存</Button>

            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                <span className="text-sm">時計を進める（満腹度の時間減少）</span>
                <Input type="number" min={1} className="h-8 w-20" value={hours} onChange={e => setHours( Math.max( 1, num( e.target.value ) ) )}/>
                <span className="text-sm">時間</span>
                <Button disabled={busy} variant="outline" onClick={() => onAdvance( hours )}>進める</Button>
                <span className="text-xs text-muted-foreground">1時間ごとに全カテゴリ −{INVENTORY_CONFIG.saturationDecayPerHour}</span>
            </div>
        </div>
    );

}

function StreakEditor( { view, busy, onSave }: { view: InventoryView; busy: boolean; onSave: ( p: TestInventoryPatch ) => void } ) {

    const debug = view.state.debug?.streak;
    const [ current, setCurrent ] = useState( debug?.current ?? view.streak.current );
    const [ lost, setLost ] = useState( debug?.lost ?? view.streak.lost );

    return (
        <div className="flex flex-col gap-3 rounded-xl border p-4">
            <p className="text-sm">
                連続日数を上書きして、回復アイテム（{ENHANCEMENTS.filter( e => e.effect.kind === "streak_restore" ).map( e => e.name ).join( "・" )}）を試せます。
                上書き中は、ダッシュボード・キャラクター画面・回復アイテムがこの値を使います（タスク完了シミュレーションには影響しません）。
            </p>
            <p className="text-sm">現在: {debug ? <b>上書き中</b> : "実データ"} ・ 有効 {view.streak.effective}日 ・ 実 {view.streak.current} ・ 途切れた分 {view.streak.lost} ・ 回復 +{view.streak.bonus}</p>
            <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm">今の連続 <Input type="number" min={0} className="h-8 w-20" value={current} onChange={e => setCurrent( num( e.target.value ) )}/></label>
                <label className="flex items-center gap-2 text-sm">途切れた連続 <Input type="number" min={0} className="h-8 w-20" value={lost} onChange={e => setLost( num( e.target.value ) )}/></label>
            </div>
            <div className="flex gap-2">
                <Button disabled={busy} onClick={() => onSave( { debugStreak: { current, lost } } )}>上書きする（回復の使用履歴もリセット）</Button>
                <Button disabled={busy || !debug} variant="outline" onClick={() => onSave( { debugStreak: null } )}>上書きをやめる</Button>
            </div>
        </div>
    );

}

function TaskSimulator( { view, projectId, busy, setBusy, onView }: { view: InventoryView; projectId: string; busy: boolean; setBusy: ( b: boolean ) => void; onView: ( v: InventoryView ) => void } ) {

    const [ input, setInput ] = useState<TestTaskInput>( () => ( {
        estimatedMinutes: 30, actualMinutes: 25,
        streakBefore: view.streak.effective, streakAfter: view.streak.effective + 1,
        dailyStreak: view.dailyStreak + 1,
        ai: { score: 80, attempt: 32, seriousness: 24 },
        seed: Math.floor( Math.random() * 1e6 ),
    } ) );
    const [ result, setResult ] = useState<TestTaskResult | null>( null );

    const set = <K extends keyof TestTaskInput>( k: K, v: TestTaskInput[K] ) => { setInput( s => ( { ...s, [k]: v } ) ); setResult( null ); };

    async function go( apply: boolean ) {
        setBusy( true );
        const res = await simulateTestTask( projectId, input, apply );
        setBusy( false );
        if( !res.ok ) { toast.error( res.message ); return; }
        setResult( res.result );
        onView( res.view );
        if( apply ) {
            toast.success( `適用しました: +${res.result.totalXp} XP` );
            // next task: streaks move on, new seed
            setInput( s => ( { ...s, streakBefore: s.streakAfter, dailyStreak: s.dailyStreak + 1, seed: Math.floor( Math.random() * 1e6 ) } ) );
        }
    }

    const field = ( label: string, k: "estimatedMinutes" | "actualMinutes" | "streakBefore" | "streakAfter" | "dailyStreak" | "seed", hint?: string ) => (
        <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">{label}</span>
            <Input type="number" min={0} className="h-8" value={input[k]} onChange={e => set( k, num( e.target.value ) )}/>
            { hint && <span className="text-muted-foreground">{hint}</span> }
        </label>
    );

    const presets: { label: string; patch: Partial<TestTaskInput> }[] = [
        { label: "連続5日に到達（発見）", patch: { streakBefore: 4, streakAfter: 5 } },
        { label: "連続10日に到達（発見＋強化）", patch: { streakBefore: 9, streakAfter: 10 } },
        { label: "今日2タスク目（レシピ）", patch: { dailyStreak: 2 } },
        { label: "今日4タスク目（レシピ＋食材）", patch: { dailyStreak: 4 } },
        { label: "最高評価（好物ほぼ確定）", patch: { estimatedMinutes: 60, actualMinutes: 20, streakAfter: 30, dailyStreak: 10, ai: { score: 100, attempt: 40, seriousness: 30 } } },
        { label: "AI分析なし", patch: { ai: null } },
    ];

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-3 rounded-xl border p-4">
                <div className="flex flex-wrap gap-1.5">
                    { presets.map( p => <Button key={p.label} size="xs" variant="outline" onClick={() => { setInput( s => ( { ...s, ...p.patch } ) ); setResult( null ); }}>{p.label}</Button> ) }
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    { field( "予定（分）", "estimatedMinutes" ) }
                    { field( "実際（分）", "actualMinutes", "時間ボーナス = 予定 ÷ 実際" ) }
                    { field( "連続日数（前）", "streakBefore" ) }
                    { field( "連続日数（後）", "streakAfter", "5・10の倍数をまたぐと報酬" ) }
                    { field( "今日の何タスク目", "dailyStreak", "2・4の倍数で報酬" ) }
                    { field( "乱数シード", "seed", "同じシードなら同じ結果" ) }
                </div>
                <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={!!input.ai} onCheckedChange={c => set( "ai", c ? { score: 80, attempt: 32, seriousness: 24 } : null )}/> AI分析あり
                </label>
                { input.ai && (
                    <div className="grid grid-cols-3 gap-3">
                        { ( [ [ "score", "AIスコア（0〜100）" ], [ "attempt", "試行（0〜40）" ], [ "seriousness", "真剣さ（0〜30）" ] ] as const ).map( ( [ k, label ] ) => (
                            <label key={k} className="flex flex-col gap-1 text-xs">
                                <span className="font-medium">{label}</span>
                                <Input type="number" min={0} className="h-8" value={input.ai![k]} onChange={e => set( "ai", { ...input.ai!, [k]: num( e.target.value ) } )}/>
                            </label>
                        ) ) }
                    </div>
                ) }
                <p className="text-xs text-muted-foreground">発動中の効果（XPアップ）はプレビューでも計算され、適用すると1回分消費されます。記録（records）は作られません。</p>
                <div className="flex gap-2">
                    <Button disabled={busy} variant="outline" onClick={() => go( false )}>プレビュー</Button>
                    <Button disabled={busy} onClick={() => go( true )}>適用する</Button>
                </div>
            </div>

            <div className={cn( "flex flex-col gap-2", !result && "justify-center" )}>
                { !result ? <p className="text-center text-sm text-muted-foreground">プレビューで結果を確認できます。</p> : <>
                    <div className="rounded-xl border p-3 text-sm">
                        <p className="font-semibold">{ result.applied ? "適用済み" : "プレビュー" }: +{result.totalXp} XP（計算式 {result.awardedXp} ＋ 重複ボーナス {result.totalXp - result.awardedXp}）</p>
                        <p className="text-xs text-muted-foreground">
                            時間 ×{result.factors.timeFactor.toFixed( 2 )} ・ 連続日数 ×{result.factors.projectStreakFactor.toFixed( 2 )} ・ 連続タスク ×{result.factors.taskStreakFactor.toFixed( 2 )} ・ AI ×{result.factors.aiFactor.toFixed( 2 )} ・ 成長 ×{result.factors.characterFactor.toFixed( 2 )} ・ 効果 ×{( result.factors.effectFactor ?? 1 ).toFixed( 2 )}
                        </p>
                    </div>
                    <TaskLootCard loot={result.loot}/>
                </> }
            </div>
        </div>
    );

}
