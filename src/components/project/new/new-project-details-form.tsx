"use client";

import { handleCreateProject, handleDetailsDef } from "@/app/project/new/clientActions";
import { getNewProjectValueAtomValue, updateNewProjectAtomValue } from "@/atoms/new_project_atom";
import AppBackground from "@/components/layout/app-background";
import { ProjectScene } from "@/components/layout/trapezium-panel";
import { isLoadingAtom } from "@/components/miscellaneous/loading-overlay";
import ProjectColorPicker from "@/components/project/project-color-picker";
import { UNDERLINE } from "@/components/project/settings/settings-parts";
import RiveCharacter, { type RiveCharacterHandle } from "@/components/rive/rive-character";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { DurationField } from "@/components/ui/duration-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_RIVE_STAGE_LEVELS } from "@/lib/character/level";
import { isProjectColor, normalizeProjectColor, type ProjectColor } from "@/lib/projects/colors";
import { WEEKDAYS, normalizeWorkDays } from "@/lib/projects/work-days";
import { cn } from "@/lib/utils";
import { zodResolver } from "@hookform/resolvers/zod";
import { addDays, addWeeks, format } from "date-fns";
import { useSetAtom } from "jotai";
import { redirect, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod/v4";
import { useWizardCancel, WizardBackButton, WizardCloseButton } from "./wizard-chrome";

export const newProjectDetailsFormSchema = z.object( {

    name: z.string().min( 1, "プロジェクト名を入力してください" ),
    character_given_name: z.string().max( 20, "キャラクターネームは20文字以内で入力してください" ),

    daily_time_goal: z.object( {

        hours: z.number().min( 0 ).max( 10 ),
        minutes: z.number().min( 0 ).max( 59 ),
        seconds: z.number().min( 0 ).max( 59 ),

    } ).refine(
        val => ( val.hours > 0 || val.minutes > 0 || val.seconds > 0 ) && val.hours * 3600 + val.minutes * 60 + val.seconds >= 120,
        { message: "2分以上の時間を指定してください" }
    ).nonoptional(),

    achieve_date_goal: z.coerce
        .date( {
            message: "有効な日付を選んでください",
        } )
        .refine(
            ( selectedDate ) => {

                const minAllowedDate = new Date();
                minAllowedDate.setHours( 0, 0, 0, 0 );
                minAllowedDate.setDate( minAllowedDate.getDate() + 14 );

                return selectedDate >= minAllowedDate;

            },
            {
                message: "達成日は今日から14日以上先にしてください",
            }
        ).nonoptional(),

    description: z.string().optional(),
    work_days: z.array( z.number() ).min( 1, { message: "頑張りたい曜日を1つ以上選んでください" } ).nonoptional(),
    color: z.string().trim().refine( isProjectColor, "有効なカラーコード（例: #00BD9D）を入力してください" ).transform( normalizeProjectColor ),

} );

const WIZARD_UNDERLINE = cn(
    UNDERLINE,
    "px-2.5 placeholder:text-white/25 dark:bg-transparent",
);

function WizardField( { id, label, aside, hint, error, children }: {
    id?: string;
    label: string;
    aside?: ReactNode;
    hint?: string;
    error?: string;
    children: ReactNode;
} ) {

    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
                <label htmlFor={id} className="text-[clamp(.875rem,.83vw,1rem)] leading-normal font-medium text-white">
                    {label}
                </label>
                {aside}
            </div>
            { hint && <p className="text-[clamp(.8rem,.83vw,1rem)] leading-snug font-medium text-white/80">{hint}</p> }
            {children}
            { error && <p role="alert" className="text-right text-xs font-medium text-destructive">{error}</p> }
        </div>
    );

}

/**
 * Figma `Page / Setup / Details` (2009:9135):
 * left diagonal panel (`Shape` on left) with fixed title + scrollable underline form + fixed dark 確定 button,
 * right plum scene showing the picked character's Rive animation + catalog name watermark.
 */
const NewProjectDetailsForm = ( { defaultColor, characters }: {
    defaultColor: ProjectColor;
    characters: CharacterSummary[];
} ) => {

    const router = useRouter();
    const riveRef = useRef<RiveCharacterHandle>( null );
    const scrollRef = useRef<HTMLDivElement>( null );
    const [ canScrollDown, setCanScrollDown ] = useState( false );

    useEffect( () => {

        const el = scrollRef.current;
        if( !el ) return;
        const update = () => setCanScrollDown( el.scrollHeight - el.scrollTop - el.clientHeight > 6 );
        update();
        const ro = new ResizeObserver( update );
        ro.observe( el );
        return () => ro.disconnect();

    }, [] );

    const form = useForm( {
        resolver: zodResolver( newProjectDetailsFormSchema ),
        defaultValues: {
            name: "",
            character_given_name: "",
            daily_time_goal: { hours: 0, minutes: 0, seconds: 0 },
            achieve_date_goal: format( addWeeks( new Date(), 2 ), "yyyy-MM-dd" ),
            work_days: [] as number[],
            description: "",
            color: defaultColor,
        },
    } );

    const { isSubmitting } = form.formState;

    // The picked character & draft values live in the browser-only Jotai atom.
    const [ catalogName, setCatalogName ] = useState<string | undefined>( undefined );
    const [ pickedCharId, setPickedCharId ] = useState<number | undefined>( undefined );

    useEffect( () => {

        const draft = getNewProjectValueAtomValue();
        const name = draft.character_name?.trim();

        if( draft.character_id !== undefined ) setPickedCharId( draft.character_id );
        if( name ) setCatalogName( name );

        if( draft.name && !form.getFieldState( "name" ).isDirty ) form.setValue( "name", draft.name );
        if( draft.description && !form.getFieldState( "description" ).isDirty ) form.setValue( "description", draft.description );
        if( draft.daily_time_goal && !form.getFieldState( "daily_time_goal" ).isDirty ) form.setValue( "daily_time_goal", draft.daily_time_goal );
        if( draft.achieve_date_goal && !form.getFieldState( "achieve_date_goal" ).isDirty ) {
            form.setValue( "achieve_date_goal", format( draft.achieve_date_goal, "yyyy-MM-dd" ) );
        }
        if( draft.work_days?.length && !form.getFieldState( "work_days" ).isDirty ) form.setValue( "work_days", draft.work_days );
        if( draft.color && !form.getFieldState( "color" ).isDirty ) form.setValue( "color", draft.color );

        const initialGiven = draft.character_given_name?.trim() || name;
        if( initialGiven && !form.getFieldState( "character_given_name" ).isDirty && !form.getValues( "character_given_name" ) ) {
            form.setValue( "character_given_name", initialGiven );
        }

    }, [ form ] );

    const setIsLoading = useSetAtom( isLoadingAtom );
    useEffect( () => () => setIsLoading( false ), [ setIsLoading ] );

    const createRequest = useRef<{ key: string; id: string } | null>( null );

    const pickedCharacter = characters.find( c => c.id === pickedCharId ) ?? characters[ 0 ];
    const watermarkText = pickedCharacter?.name ?? catalogName ?? "";

    function saveDraftAndBack() {

        const v = form.getValues();
        const parsedDate = v.achieve_date_goal ? new Date( String( v.achieve_date_goal ) ) : undefined;
        updateNewProjectAtomValue( {
            name: v.name,
            character_given_name: v.character_given_name,
            daily_time_goal: v.daily_time_goal,
            achieve_date_goal: parsedDate && !Number.isNaN( parsedDate.getTime() ) ? parsedDate : undefined,
            description: v.description,
            work_days: v.work_days,
            color: v.color,
        } );
        router.push( "/project/new/character" );

    }

    async function onSubmit( data: z.infer<typeof newProjectDetailsFormSchema> ) {

        const givenName = data.character_given_name.trim() || catalogName;

        if( !givenName ) {

            form.setError( "character_given_name", { message: "キャラクターネームを入力してください" } );
            return;

        }

        setIsLoading( true );

        const details = { ...data, character_given_name: givenName };
        const key = JSON.stringify( details );
        if( createRequest.current?.key !== key ) createRequest.current = { key, id: crypto.randomUUID() };
        let projectId: string;
        try {
            await handleDetailsDef( details );
            projectId = ( await handleCreateProject( createRequest.current.id ) ).id;
        } catch( error ) {
            if( error && typeof error === "object" && "digest" in error && String( error.digest ).startsWith( "NEXT_REDIRECT" ) ) throw error;
            setIsLoading( false );
            toast.error( "プロジェクトを作成できませんでした。もう一度お試しください。" );
            return;
        }
        redirect( `/project/new/complete?projectId=${projectId}` );

    }

    const onCancel = useWizardCancel( () => form.formState.isDirty );

    return (
        <ProjectScene>

            {/* Left diagonal panel (exact Figma 1031×1080 `Rectangle 27`, polygon 41.2% top → 53.7% bottom) */}
            <AppBackground variant="Shape" shapeSide="left"/>

            <WizardCloseButton onClick={onCancel}/>
            <WizardBackButton onClick={saveDraftAndBack}/>

            {/* Right plum stage: picked character watermark + real Rive animation */}
            { pickedCharacter && (
                <section
                    aria-label="選択中のキャラクター"
                    className="pointer-events-none absolute inset-y-0 right-0 left-[46vw] z-1 hidden flex-col items-center justify-center lg:flex"
                >
                    { watermarkText && (
                        <p
                            aria-hidden
                            className="pointer-events-none absolute top-[24.9dvh] left-1/2 z-0 -translate-x-1/2 leading-none font-black tracking-[0.03em] whitespace-nowrap text-white/14 select-none [text-shadow:.73vw_.63vw_.21vw_#00000014]"
                            style={{ fontSize: `min(11.25vw, ${42 / Math.max( 1, [ ...watermarkText ].length )}vw)` }}
                        >
                            {watermarkText}
                        </p>
                    ) }

                    <RiveCharacter
                        key={`details-rive-${pickedCharacter.id}`}
                        ref={riveRef}
                        character={{
                            rive_model: pickedCharacter.rive_model,
                            rive_stage_levels: pickedCharacter.rive_stage_levels?.length ? pickedCharacter.rive_stage_levels : [ ...DEFAULT_RIVE_STAGE_LEVELS ],
                        }}
                        level={1}
                        onMouseDown={() => riveRef.current?.react( Math.random() < 0.5 ? "happy" : "encouraged" )}
                        className="pointer-events-auto relative z-1 size-[min(74dvh,42vw)] cursor-pointer"
                    />
                </section>
            ) }

            {/* Left form column: fixed header + scrollable fields + fixed bottom 確定 button */}
            <div className="relative z-10 flex h-dvh w-full max-w-[min(92vw,clamp(24rem,36vw,43.5rem))] flex-col pt-[clamp(2.5rem,9.5dvh,6.75rem)] pb-[clamp(3.75rem,8.5dvh,5.5rem)] pl-[clamp(1.5rem,5vw,6rem)] pr-4">

                <header className="shrink-0 pb-[clamp(1rem,2.6dvh,1.75rem)]">
                    <h1 className="text-[clamp(1.75rem,2.5vw,3rem)] leading-tight font-medium text-white">
                        プロジェクト詳細
                    </h1>
                </header>

                <form
                    id="new-project-details-form"
                    onSubmit={form.handleSubmit( onSubmit )}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    <div
                        ref={scrollRef}
                        onScroll={e => {
                            const el = e.currentTarget;
                            setCanScrollDown( el.scrollHeight - el.scrollTop - el.clientHeight > 6 );
                        }}
                        style={ canScrollDown ? {
                            maskImage: "linear-gradient(to bottom, black calc(100% - 56px), transparent 100%)",
                            WebkitMaskImage: "linear-gradient(to bottom, black calc(100% - 56px), transparent 100%)",
                        } : undefined }
                        className="flex min-h-0 flex-1 flex-col gap-[clamp(1rem,2.4dvh,1.75rem)] overflow-y-auto pr-2 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >

                        {/* Project Name */}
                        <Controller
                            name="name"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <WizardField id="new-project-details-form-name" label="プロジェクト名" error={fieldState.error?.message}>
                                    <Input
                                        {...field}
                                        id="new-project-details-form-name"
                                        aria-invalid={fieldState.invalid}
                                        placeholder="これを達成するぞ！"
                                        className={WIZARD_UNDERLINE}
                                    />
                                </WizardField>
                            ) }
                        />

                        {/* Character Name */}
                        <Controller
                            name="character_given_name"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <WizardField id="new-project-details-form-character-given-name" label="キャラクターネーム" error={fieldState.error?.message}>
                                    <Input
                                        {...field}
                                        id="new-project-details-form-character-given-name"
                                        aria-invalid={fieldState.invalid}
                                        placeholder={ catalogName ?? "いい名前を付けよう！" }
                                        className={WIZARD_UNDERLINE}
                                    />
                                </WizardField>
                            ) }
                        />

                        {/* Daily Time Goal */}
                        <Controller
                            name="daily_time_goal"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <WizardField id="new-project-details-form-daily-time-goal" label="目標時間（毎日）" error={fieldState.error?.message}>
                                    <div className="border-b border-deep px-2.5 py-2">
                                        <DurationField
                                            id="new-project-details-form-daily-time-goal"
                                            value={field.value}
                                            onChange={field.onChange}
                                            maxHours={10}
                                            aria-invalid={fieldState.invalid}
                                        />
                                    </div>
                                </WizardField>
                            ) }
                        />

                        {/* Achieve Date Goal */}
                        <Controller
                            name="achieve_date_goal"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <WizardField id="new-project-details-form-achieve-date-goal" label="達成日時" error={fieldState.error?.message}>
                                    <DatePicker
                                        id="new-project-details-form-achieve-date-goal"
                                        value={ field.value == null ? "" : String( field.value ) }
                                        onChange={field.onChange}
                                        min={format( addDays( new Date(), 14 ), "yyyy-MM-dd" )}
                                        aria-invalid={fieldState.invalid}
                                        placeholder="いつ頃目標を達成したい？"
                                        className={cn( WIZARD_UNDERLINE, "justify-start gap-3 bg-transparent hover:bg-transparent" )}
                                    />
                                </WizardField>
                            ) }
                        />

                        {/* Description */}
                        <Controller
                            name="description"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <WizardField id="new-project-details-form-description" label="説明（選択）" error={fieldState.error?.message}>
                                    <Textarea
                                        {...field}
                                        id="new-project-details-form-description"
                                        aria-invalid={fieldState.invalid}
                                        placeholder="説明入れたほうがわかりやすい！"
                                        className={cn( WIZARD_UNDERLINE, "h-auto min-h-[clamp(4.5rem,10dvh,7.4rem)] max-h-[16dvh] resize-none py-2 leading-normal" )}
                                    />
                                </WizardField>
                            ) }
                        />

                        {/* Color (placed between description and weekly goal, clickable swatch + hex input) */}
                        <Controller
                            name="color"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <WizardField
                                    id="new-project-details-form-color"
                                    label="カラー"
                                    hint="＊カレンダーでプロジェクトを見分けるための色です"
                                    error={fieldState.error?.message}
                                >
                                    <ProjectColorPicker
                                        id="new-project-details-form-color"
                                        value={field.value}
                                        onChange={field.onChange}
                                        aria-label="カラー"
                                        aria-invalid={fieldState.invalid}
                                    />
                                </WizardField>
                            ) }
                        />

                        {/* Work Days (Figma 7 flat tiles + MVP 8.7 すべて選択 / 選択解除) */}
                        <Controller
                            name="work_days"
                            control={form.control}
                            render={ ( { field, fieldState } ) => (
                                <WizardField
                                    label="週間目標（曜日）"
                                    hint="＊頑張りたい曜日を選びましょう"
                                    error={fieldState.error?.message}
                                    aside={
                                        <div className="flex gap-1">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="xs"
                                                onClick={() => field.onChange( normalizeWorkDays( WEEKDAYS.map( day => day.value ) ) )}
                                                className="text-white/75 hover:bg-surface-row hover:text-white"
                                            >
                                                すべて選択
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="xs"
                                                onClick={() => field.onChange( [] )}
                                                className="text-white/75 hover:bg-surface-row hover:text-white"
                                            >
                                                選択解除
                                            </Button>
                                        </div>
                                    }
                                >
                                    <div role="group" aria-label="週間目標（曜日）" className="mt-1 grid grid-cols-7 gap-1">
                                        { WEEKDAYS.map( day => {

                                            const on = !!field.value?.includes( day.value );

                                            return (
                                                <button
                                                    key={day.value}
                                                    type="button"
                                                    role="checkbox"
                                                    aria-checked={on}
                                                    onClick={() => {
                                                        const list = field.value ?? [];
                                                        field.onChange( on ? list.filter( v => v !== day.value ) : [ ...list, day.value ] );
                                                    }}
                                                    className={cn(
                                                        "h-[clamp(2.75rem,5.65dvh,3.8125rem)] w-full cursor-pointer text-[clamp(1rem,1.25vw,1.5rem)] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-teal",
                                                        on ? "bg-field text-white" : "bg-surface-row text-white/73 hover:bg-field/60",
                                                    )}
                                                >
                                                    {day.label}
                                                </button>
                                            );

                                        } ) }
                                    </div>
                                </WizardField>
                            ) }
                        />

                    </div>

                    {/* Fixed footer with Figma dark 確定 button (`START` 2009:9184) */}
                    <div className="mt-[clamp(.75rem,2dvh,1.5rem)] flex shrink-0 justify-end pt-2">
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="flex h-[clamp(2.875rem,5.18dvh,3.5rem)] w-[clamp(9rem,10.1vw,12.125rem)] cursor-pointer items-center justify-center bg-[#33152acf] text-[clamp(1.1rem,1.25vw,1.5rem)] font-medium text-white outline-none transition-colors hover:bg-dark focus-visible:ring-2 focus-visible:ring-teal disabled:pointer-events-none disabled:opacity-50"
                        >
                            { isSubmitting ? "送信中..." : "確定" }
                        </button>
                    </div>
                </form>

            </div>

        </ProjectScene>
    );

};

export default NewProjectDetailsForm;
