"use client"

import { updateProjectSettings } from "@/app/project/[projectId]/(ready)/settings/serverActions";
import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import { MaterialPanel } from "@/components/material/material-page-header";
import MaterialTabTrigger from "@/components/material/material-tab-trigger";
import { confirmDialog } from "@/components/miscellaneous/confirm-dialog";
import ProjectColorPicker from "@/components/project/project-color-picker";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DurationField } from "@/components/ui/duration-field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { errorText } from "@/lib/errors/display";
import { characterThumbnail } from "@/lib/character/level";
import { buildSettingsPatch, canRenameCharacter, CHARACTER_NAME_MAX, DAILY_GOAL_MAX_HOURS, projectToSettingsInput, settingsSourceFromProject, type ProjectSettingsInput } from "@/lib/projects/settings";
import { projectColorStyle } from "@/lib/projects/colors";
import type { StreakRecord } from "@/lib/projects/streak-record";
import { WEEKDAYS } from "@/lib/projects/work-days";
import type { PhaseOption } from "@/lib/phases/roadmap";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { File, FilePenLine, List, Pencil } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Controller, useForm, type FieldErrors, type Resolver } from "react-hook-form";
import { toast } from "sonner";
import SettingsActionTab from "./settings-action-tab";
import { LockedNote, PANEL_BUTTON, SettingsField, UNDERLINE } from "./settings-parts";
import type { SettingsTab } from "./settings-tabs";
import { useProjectLifecycle } from "./use-project-lifecycle";
import { useUnsavedSettings } from "./use-unsaved-settings";

type Props = {
    project: Project;
    hasActiveTask: boolean;
    hasActivePhase: boolean;
    phases: PhaseOption[];
    resetReady: boolean;
    cleanupPending: boolean;
    streak: StreakRecord;
    initialTab: SettingsTab;
};

const formatDuration = ( { hours, minutes, seconds }: ProjectSettingsInput["daily_time_goal"] ) =>
    [ hours > 0 && `${hours}時間`, minutes > 0 && `${minutes}分`, seconds > 0 && `${seconds}秒` ].filter( Boolean ).join( "" ) || "未設定";

const PANEL_TITLE = "min-w-0 truncate text-[clamp(1.75rem,2.5vw,3rem)] leading-tight font-semibold text-white";
const HR = <div aria-hidden className="h-px shrink-0 bg-white/20"/>;

/**
 * Figma `Page / Project / Settings / Basic · Goal · Action`: the project settings as three tabs on a bookmark rail.
 * One form covers 基本設定 and 目標設定 (one 編集 / 保存 / 取消, one dirty state); アクション holds the resets, status and delete.
 */
export default function SettingsScreen( { project, hasActiveTask, hasActivePhase, phases, resetReady, cleanupPending, streak, initialTab }: Props ) {

    const router = useRouter();

    const current = useMemo( () => settingsSourceFromProject( project ), [ project ] );
    const saved = useMemo( () => projectToSettingsInput( current ), [ current ] );
    const canRename = canRenameCharacter( current );

    const [ tab, setTab ] = useState<SettingsTab>( initialTab );
    const [ editing, setEditing ] = useState( false );
    const [ saving, setSaving ] = useState( false );
    const [ pendingRename, setPendingRename ] = useState<ProjectSettingsInput | null>( null );

    const lifecycle = useProjectLifecycle( project );

    // Same rules as the server action (buildSettingsPatch), checked against the saved row.
    const resolver: Resolver<ProjectSettingsInput> = async ( values ) => {

        const result = buildSettingsPatch( current, values );

        if( result.ok ) return { values, errors: {} };

        const errors: FieldErrors<ProjectSettingsInput> = {};
        for( const [ field, message ] of Object.entries( result.errors ) )
            errors[ field as keyof ProjectSettingsInput ] = { type: "validate", message };

        return { values: {}, errors };

    };

    const form = useForm<ProjectSettingsInput>( { resolver, defaultValues: saved } );

    // a fresh row after saving / router.refresh()
    useEffect( () => {

        if( editing ) return;
        form.reset( saved );

    }, [ saved ] ); // eslint-disable-line react-hooks/exhaustive-deps

    const dirty = editing && form.formState.isDirty;
    useUnsavedSettings( dirty );

    const locked = !editing || saving;

    const changeTab = ( next: SettingsTab ) => {

        setTab( next );
        window.history.replaceState( null, "", next === "basic" ? window.location.pathname : `?tab=${next}` );

    };

    const startEditing = () => {

        if( hasActiveTask ) return;
        form.reset( saved );
        setEditing( true );

    };

    const cancelEditing = async () => {

        if( form.formState.isDirty && !await confirmDialog( {
            title: "保存されていない変更を破棄しますか？",
            description: "変更した内容は保存されません",
            confirmLabel: "破棄する",
            cancelLabel: "編集に戻る",
            destructive: true,
        } ) ) return;

        form.reset( saved );
        setEditing( false );

    };

    const save = async ( values: ProjectSettingsInput ) => {

        setSaving( true );

        try {

            const result = await updateProjectSettings( project.id, values );

            if( !result.ok ) {

                for( const [ field, message ] of Object.entries( result.errors ?? {} ) )
                    form.setError( field as keyof ProjectSettingsInput, { type: "server", message } );

                toast.error( result.message, { position: "top-left" } );
                return;

            }

            toast.success( result.changed.length > 0 ? "設定を保存しました！" : "変更はありませんでした", { position: "top-left" } );

            form.reset( values );
            setEditing( false );
            router.refresh();

        } catch( e ) {

            toast.error( errorText( e, "設定を保存できませんでした" ), { position: "top-left" } );

        } finally {

            setSaving( false );

        }

    };

    const onSubmit = form.handleSubmit( values => {

        if( canRename && values.character_given_name.trim() !== saved.character_given_name ) {

            setPendingRename( values );
            return;

        }

        return save( values );

    } );

    const character = project.activeCharacter;
    const characterName = character.characters?.name;

    const tabs: { id: SettingsTab; title: string; icon: ReactNode }[] = [
        { id: "basic", title: "基本設定", icon: <List aria-hidden className="size-6 shrink-0 text-white"/> },
        { id: "goal", title: "目標設定", icon: <File aria-hidden className="size-6 shrink-0 text-white"/> },
        { id: "action", title: "アクション", icon: <FilePenLine aria-hidden className="size-6 shrink-0 text-white"/> },
    ];

    /** title row of 基本設定 / 目標設定 with the 編集 / 保存 / 取消 buttons */
    const formHeader = (
        <>
            <header className="flex shrink-0 items-center justify-between gap-6">

                <h1 className={PANEL_TITLE}>プロジェクト設定</h1>

                <div className="flex shrink-0 items-center gap-[1.35vw]">

                    { dirty && <span className="text-xs text-destructive">保存されていない変更があります</span> }

                    { editing ? (
                        <>
                            <Button type="submit" form="project-settings-form" className={PANEL_BUTTON} disabled={saving || !form.formState.isDirty}>{ saving ? "保存中…" : "保存" }</Button>
                            <Button variant="destructive" className={PANEL_BUTTON} onClick={cancelEditing} disabled={saving}>取消</Button>
                        </>
                    ) : (
                        <Button className={PANEL_BUTTON} onClick={startEditing} disabled={hasActiveTask}>編集</Button>
                    ) }

                </div>

            </header>

            { hasActiveTask && <p className="-mt-2 text-sm text-amber">タスク実行中（レポート未提出を含む）は設定を変更できません。ライブタスクを完了してレポートを確定するか、中止してから変更してください。</p> }

            {HR}
        </>
    );

    return (

        <ProjectScene>

            <TrapeziumPanel shape="settings" className="z-0"/>

            <Tabs orientation="vertical" value={tab} onValueChange={value => changeTab( value as SettingsTab )} className="absolute inset-0 z-10 gap-0">

                {/* bookmark rail */}
                <TabsList variant="line" className="absolute top-[12.2dvh] left-[83.6vw] h-auto! w-[clamp(11.5rem,12.9vw,15.5rem)] items-stretch justify-start gap-2 rounded-none bg-transparent p-0">
                    { tabs.map( t => <MaterialTabTrigger key={t.id} value={t.id} title={t.title} selected={tab === t.id} icon={t.icon}/> ) }
                </TabsList>

                <form id="project-settings-form" onSubmit={onSubmit} className="contents">

                    {/* 基本設定 */}
                    <TabsContent value="basic" className="absolute top-[5.56dvh] left-[14.1vw] h-[89dvh] w-[69.5vw]">
                        <MaterialPanel className="gap-[clamp(1rem,2.96dvh,2rem)]">

                            {formHeader}

                            <div className="flex min-h-0 flex-1 flex-col gap-[clamp(1rem,2.96dvh,2rem)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                                {/* locked details */}
                                <div className="flex shrink-0 items-center justify-between gap-6">
                                    <div className="flex min-w-0 items-center gap-[clamp(1rem,1.9vw,2.25rem)]">

                                        { characterName && (
                                            <span className="relative size-[clamp(5rem,5.94vw,7.125rem)] shrink-0 overflow-hidden bg-dark">
                                                <Image src={characterThumbnail( character.characters )} alt={characterName} fill sizes="115px" className="object-cover"/>
                                                <span aria-hidden className="absolute inset-0 bg-black/20"/>
                                            </span>
                                        ) }

                                        <dl className="grid w-[min(26.6vw,32rem)] grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-[clamp(.8rem,.83vw,1rem)] font-medium text-white">
                                            <dt>キャラクター</dt><dd className="text-right">{ characterName ?? "-" }</dd>
                                            <dt>レベル / XP</dt><dd className="text-right tabular-nums">Lv.{character.level} / {Number( character.growth_xp ).toLocaleString( "ja-JP" )} XP</dd>
                                            <dt>連続日数 / 記録</dt><dd className="text-right tabular-nums">{streak.current} 日 / {streak.record} 日</dd>
                                            <dt>作成日</dt><dd className="text-right tabular-nums">{ format( new Date( project.created_at ), "yyyy / MM / dd" ) }</dd>
                                        </dl>

                                    </div>
                                    <LockedNote/>
                                </div>

                                {HR}

                                <Controller name="name" control={form.control} render={ ( { field, fieldState } ) => (
                                    <SettingsField id="settings-name" label="プロジェクト名" error={fieldState.error?.message}>
                                        <Input { ...field } id="settings-name" disabled={locked} aria-invalid={fieldState.invalid} className={UNDERLINE}/>
                                    </SettingsField>
                                ) }/>

                                <Controller name="character_given_name" control={form.control} render={ ( { field, fieldState } ) => (
                                    <SettingsField id="settings-character-name" label="キャラクターネーム" aside={ !canRename && <LockedNote/> } error={fieldState.error?.message}
                                        hint={ canRename ? "＊キャラクターネームは1回だけ変更できます" : "＊キャラクターネームは変更済みのため、これ以上変更できません" }>
                                        <Input { ...field } id="settings-character-name" maxLength={CHARACTER_NAME_MAX} disabled={locked || !canRename} aria-invalid={fieldState.invalid} className={UNDERLINE}/>
                                    </SettingsField>
                                ) }/>

                                <Controller name="description" control={form.control} render={ ( { field, fieldState } ) => (
                                    <SettingsField id="settings-description" label="説明" error={fieldState.error?.message}>
                                        <Textarea { ...field } id="settings-description" disabled={locked} aria-invalid={fieldState.invalid}
                                            className={cn( UNDERLINE, "h-auto min-h-[clamp(3.5rem,8.3dvh,5.625rem)] max-h-[16dvh] resize-none py-2 leading-normal" )}/>
                                    </SettingsField>
                                ) }/>

                                <Controller name="color" control={form.control} render={ ( { field, fieldState } ) => (
                                    <SettingsField label="カラー" error={fieldState.error?.message}
                                        hint={ editing ? "＊カレンダーやプロジェクト一覧で使われる色です" : undefined }>
                                        { editing ? (
                                            <div className="px-[17px]">
                                                <ProjectColorPicker value={field.value} onChange={field.onChange} disabled={saving} aria-invalid={fieldState.invalid}/>
                                            </div>
                                        ) : (
                                            <div className="flex h-[41px] items-center gap-3.5 border-b border-deep px-5 text-[clamp(1rem,1.04vw,1.25rem)] font-medium text-white">
                                                <span aria-hidden className={cn( "h-6 w-[clamp(5rem,7.1vw,8.5rem)] border border-surface-dark", projectColorStyle( field.value ).dot )}/>
                                                {projectColorStyle( field.value ).label}
                                            </div>
                                        ) }
                                    </SettingsField>
                                ) }/>

                            </div>

                        </MaterialPanel>
                    </TabsContent>

                    {/* 目標設定 */}
                    <TabsContent value="goal" className="absolute top-[5.56dvh] left-[14.1vw] h-[89dvh] w-[69.5vw]">
                        <MaterialPanel className="gap-[clamp(1rem,2.96dvh,2rem)]">

                            {formHeader}

                            <div className="flex min-h-0 flex-1 flex-col gap-[clamp(1rem,2.96dvh,2rem)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                                <SettingsField label="夢" aside={ <Button type="button" size="modal" variant="secondary" disabled={hasActiveTask} onClick={() => lifecycle.open( "dream" )}><Pencil/> 夢を編集</Button> }>
                                    <p className="flex min-h-[41px] items-center border-b border-deep px-[17px] py-1.5 text-[clamp(1rem,1.04vw,1.25rem)] font-medium break-words whitespace-pre-wrap text-white">{stripTrailingPeriods( project.final_goal )}</p>
                                </SettingsField>

                                <Controller name="achieve_date_goal" control={form.control} render={ ( { field, fieldState } ) => (
                                    <SettingsField id="settings-achieve-date" label="達成日時" error={fieldState.error?.message}
                                        hint={ editing ? "＊変更する場合は今日以降の日付を選んでください" : undefined }>
                                        <DatePicker id="settings-achieve-date" value={field.value ?? ""} onChange={field.onChange} min={ editing ? format( new Date(), "yyyy-MM-dd" ) : undefined }
                                            disabled={locked} aria-invalid={fieldState.invalid}
                                            className={cn( UNDERLINE, "justify-start gap-3 bg-transparent hover:bg-transparent disabled:opacity-100" )}/>
                                    </SettingsField>
                                ) }/>

                                <Controller name="daily_time_goal" control={form.control} render={ ( { field, fieldState } ) => (
                                    <SettingsField id="settings-daily-goal" label="目標時間（毎日）" error={fieldState.error?.message}>
                                        { locked ? (
                                            <Input id="settings-daily-goal" value={formatDuration( field.value )} disabled readOnly className={UNDERLINE}/>
                                        ) : (
                                            <div className="px-[17px]">
                                                <DurationField id="settings-daily-goal" value={field.value} onChange={field.onChange} maxHours={DAILY_GOAL_MAX_HOURS} aria-invalid={fieldState.invalid}/>
                                            </div>
                                        ) }
                                    </SettingsField>
                                ) }/>

                                <Controller name="work_days" control={form.control} render={ ( { field, fieldState } ) => (
                                    <SettingsField label="週間目標（曜日）" error={fieldState.error?.message}>
                                        <div role="group" aria-label="週間目標（曜日）" className="flex flex-wrap gap-4">
                                            { WEEKDAYS.map( day => {

                                                const on = !!field.value?.includes( day.value );

                                                return (
                                                    <button key={day.value} type="button" role="checkbox" aria-checked={on} disabled={locked}
                                                        onClick={ () => {
                                                            const list = field.value ?? [];
                                                            field.onChange( on ? list.filter( v => v !== day.value ) : [ ...list, day.value ] );
                                                        } }
                                                        className={cn(
                                                            "h-[clamp(2.75rem,5.65dvh,3.8125rem)] w-[clamp(3.25rem,4.69vw,5.625rem)] text-[clamp(1.1rem,1.25vw,1.5rem)] font-medium text-white/73 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-teal",
                                                            on ? "bg-field" : "bg-surface-row",
                                                            locked ? "cursor-default" : "cursor-pointer hover:bg-field/70",
                                                        )}>
                                                        {day.label}
                                                    </button>
                                                );

                                            } ) }
                                        </div>
                                    </SettingsField>
                                ) }/>

                            </div>

                        </MaterialPanel>
                    </TabsContent>

                </form>

                {/* アクション */}
                <TabsContent value="action" className="absolute top-[5.56dvh] left-[14.1vw] h-[89dvh] w-[69.5vw]">
                    <MaterialPanel className="gap-[clamp(1rem,2.96dvh,2rem)]">

                        <header className="flex shrink-0 flex-col gap-1">
                            <h1 className={PANEL_TITLE}>プロジェクトアクション</h1>
                            <p className="text-[clamp(.9rem,1.25vw,1.5rem)] leading-snug font-medium text-white">この操作は元に戻せません　影響範囲をよく確認してから実行してください</p>
                        </header>

                        {HR}

                        { hasActiveTask && <p className="-mt-2 text-sm text-amber">タスク実行中（レポート未提出を含む）はリセット・削除できません。</p> }

                        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                            <SettingsActionTab project={project} hasActiveTask={hasActiveTask} hasActivePhase={hasActivePhase} phases={phases}
                                resetReady={resetReady} cleanupPending={cleanupPending} openLifecycle={lifecycle.open}/>
                        </div>

                    </MaterialPanel>
                </TabsContent>

            </Tabs>

            {lifecycle.dialogs}

            <Dialog open={pendingRename != null} onOpenChange={ open => { if( !open ) setPendingRename( null ) } }>
                <DialogContent className="sm:max-w-[440px]">
                    <DialogHeader>
                        <DialogTitle>キャラクターネームを変更しますか？</DialogTitle>
                        <DialogDescription className="text-xs leading-relaxed text-white/85">
                            「{ saved.character_given_name }」→「{ pendingRename?.character_given_name.trim() }」に変更します。キャラクターネームは1回しか変更できないため、この後は変更できません。
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2.5">
                        <Button size="modal" variant="secondary" onClick={() => setPendingRename( null )}>戻る</Button>
                        <Button size="modal" onClick={() => { const values = pendingRename; setPendingRename( null ); if( values ) void save( values ); }}>変更して保存</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </ProjectScene>

    );

}
