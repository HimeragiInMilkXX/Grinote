"use client"

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import z from "zod/v4";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { CheckCircle2, CircleHelp, ShieldAlert } from "lucide-react";
import { checkSpontaneousTask, getSpontaneousTimerSuggestion, startSpontaneousTask, type ClarificationInput, type SpontaneousDraftInput } from "@/app/project/[projectId]/(ready)/spontaneous/serverActions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DurationField } from "@/components/ui/duration-field";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import TimerPicker, { loadLastTimerChoice, saveLastTimerChoice } from "@/components/project/onair/timer/timer-picker";
import { requestTimerNotificationPermission } from "@/components/project/onair/timer/timer-notify";
import { spontaneousFormSchema, SPONTANEOUS_LIMITS } from "@/lib/spontaneous/schema";
import { suggestionToChoice, type TimerSuggestion } from "@/lib/timer/suggest";
import type { TimerChoice } from "@/lib/timer/types";
import { errorText } from "@/lib/errors/display";

type FormInput = z.input<typeof spontaneousFormSchema>;

type Step =
    | { name: "form" }
    | { name: "checking" }
    | { name: "clarify"; round: number; questions: string[]; reason: string }
    | { name: "irrelevant"; reason: string }
    | { name: "timer"; token: string };

const DEFAULT_LIMIT = { hours: 0, minutes: 25, seconds: 0 };

const isRedirect = ( e: unknown ) => !!e && typeof e === "object" && "digest" in e && String( ( e as { digest: unknown } ).digest ).startsWith( "NEXT_REDIRECT" );

/**
 * 単発タスク flow: form → AI relevance check (it may ask a question or two) → timer → start.
 * Editing the task after the check throws the pass away (the server token is bound to the draft).
 */
const SpontaneousTaskFlow = ( { projectId }: { projectId: string } ) => {

    const [ step, setStep ] = useState<Step>( { name: "form" } );
    const [ useLimit, setUseLimit ] = useState( false );
    // answered questions of earlier rounds (sent back with every check)
    const [ answered, setAnswered ] = useState<ClarificationInput[]>( [] );
    const [ answers, setAnswers ] = useState<string[]>( [] );
    // the draft the current token belongs to
    const [ checked, setChecked ] = useState<SpontaneousDraftInput | null>( null );
    const [ message, setMessage ] = useState<string | null>( null );

    const form = useForm<FormInput>( {
        resolver: zodResolver( spontaneousFormSchema ),
        defaultValues: { task_name: "", description: "" },
    } );

    const toDraft = ( v: FormInput ): SpontaneousDraftInput => ( {
        task_name: v.task_name,
        description: v.description ?? "",
        ...( useLimit && v.time_limit ? { time_limit: v.time_limit } : {} ),
    } );

    const runCheck = async ( draft: SpontaneousDraftInput, history: ClarificationInput[] ) => {

        setMessage( null );
        setStep( { name: "checking" } );

        const res = await checkSpontaneousTask( projectId, draft, history ).catch( e => ( { ok: false as const, message: errorText( e, "確認できませんでした" ) } ) );

        if( !res.ok ) {
            setMessage( res.message );
            setStep( { name: "form" } );
            return;
        }

        if( res.status === "relevant" ) {
            setChecked( draft );
            setStep( { name: "timer", token: res.token } );
        }
        else if( res.status === "clarify" ) {
            setAnswers( res.questions.map( () => "" ) );
            setStep( { name: "clarify", round: res.round, questions: res.questions, reason: res.reason } );
        }
        else setStep( { name: "irrelevant", reason: res.reason } );

    };

    const onSubmit = ( values: FormInput ) => {
        setAnswered( [] );
        void runCheck( toDraft( values ), [] );
    };

    const submitAnswers = () => {
        if( step.name !== "clarify" ) return;
        const next = [ ...answered, ...step.questions.map( ( question, i ) => ( { round: step.round, question, answer: answers[ i ] ?? "" } ) ) ];
        setAnswered( next );
        void runCheck( toDraft( form.getValues() ), next );
    };

    const backToForm = () => {
        setAnswered( [] );
        setChecked( null );
        setMessage( null );
        setStep( { name: "form" } );
    };

    // each step has its own key: without it React reuses the footer buttons' DOM nodes between steps, and a click on
    // 「編集…」 would turn that very button into the form's submit button before the click's default action runs
    if( step.name === "checking" ) return (
        <Card key="checking" className="w-full max-w-2xl">
            <CardContent className="flex flex-col items-center gap-3 py-10" aria-live="polite">
                <Spinner className="size-6"/>
                <p className="shimmer text-muted-foreground">AIがプロジェクトの目標との関連を確認しています…</p>
            </CardContent>
        </Card>
    );

    if( step.name === "clarify" ) return (
        <Card key="clarify" className="w-full max-w-2xl">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-2xl"><CircleHelp className="size-6 text-violet-600"/> もう少し教えてください</CardTitle>
                <CardDescription>目標との関連を判断するために、AIが質問しています（{step.round}/2）。{step.reason}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
                { step.questions.map( ( q, i ) => (
                    <Field key={i}>
                        <FieldLabel htmlFor={`spontaneous-answer-${i}`}>{q}</FieldLabel>
                        <Textarea id={`spontaneous-answer-${i}`} value={answers[ i ] ?? ""} maxLength={500} placeholder="わかる範囲で書いてください"
                            onChange={e => setAnswers( a => a.map( ( x, j ) => j === i ? e.target.value : x ) )}/>
                    </Field>
                ) ) }
            </CardContent>
            <CardFooter className="flex justify-between gap-2">
                <Button variant="outline" onClick={backToForm}>内容を編集する</Button>
                <Button onClick={submitAnswers}>回答して確認する</Button>
            </CardFooter>
        </Card>
    );

    if( step.name === "irrelevant" ) return (
        <Card key="irrelevant" className="w-full max-w-2xl">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-2xl"><ShieldAlert className="size-6 text-amber-600"/> このタスクは始められません</CardTitle>
                <CardDescription>AIは、このタスクがプロジェクトの最終目標につながるとは判断できませんでした。</CardDescription>
            </CardHeader>
            <CardContent>
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/40">{step.reason}</p>
                <p className="mt-3 text-sm text-muted-foreground">目標とのつながりが伝わるように、名前や説明を書き直してもう一度確認できます。</p>
            </CardContent>
            <CardFooter className="flex justify-between gap-2">
                <Button variant="outline" render={<Link href={`/project/${projectId}/dashboard`}/>} nativeButton={false}>ダッシュボードに戻る</Button>
                <Button onClick={backToForm}>編集してもう一度確認する</Button>
            </CardFooter>
        </Card>
    );

    if( step.name === "timer" && checked ) return (
        <TimerStep key="timer" projectId={projectId} draft={checked} token={step.token} onBack={backToForm}/>
    );

    return (
        <Card key="form" className="w-full max-w-2xl">
            <CardHeader>
                <CardTitle className="text-2xl">単発タスクを始める</CardTitle>
                <CardDescription>今日の予定はおわりました。ツリーにないタスクを、その場で決めて取り組めます。始める前に、プロジェクトの目標につながるかをAIが確認します。</CardDescription>
            </CardHeader>
            <CardContent>
                <form id="spontaneous-form" onSubmit={form.handleSubmit( onSubmit )}>
                    <FieldGroup>

                        <Controller name="task_name" control={form.control} render={ ( { field, fieldState } ) => (
                            <Field data-invalid={fieldState.invalid}>
                                <FieldLabel htmlFor="spontaneous-name">タスクネーム</FieldLabel>
                                <Input {...field} id="spontaneous-name" maxLength={SPONTANEOUS_LIMITS.nameMax} aria-invalid={fieldState.invalid} placeholder="今からやることを一言で" autoComplete="off"/>
                                { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                            </Field>
                        ) }/>

                        <Controller name="description" control={form.control} render={ ( { field, fieldState } ) => (
                            <Field data-invalid={fieldState.invalid}>
                                <FieldLabel htmlFor="spontaneous-description">説明（選択）</FieldLabel>
                                <FieldDescription>何をするのか、どう目標につながるのかを書くと、確認がスムーズです。</FieldDescription>
                                <Textarea {...field} value={field.value ?? ""} id="spontaneous-description" maxLength={SPONTANEOUS_LIMITS.descriptionMax} aria-invalid={fieldState.invalid} className="max-h-[22vh]" autoComplete="off"/>
                                { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                            </Field>
                        ) }/>

                        <Controller name="time_limit" control={form.control} render={ ( { field, fieldState } ) => (
                            <Field data-invalid={fieldState.invalid}>
                                <div className="flex items-center gap-2">
                                    <Checkbox id="spontaneous-use-limit" checked={useLimit} className="border-black/50"
                                        onCheckedChange={v => {
                                            const on = v === true;
                                            setUseLimit( on );
                                            form.setValue( "time_limit", on ? ( form.getValues( "time_limit" ) ?? DEFAULT_LIMIT ) : undefined, { shouldValidate: true } );
                                        }}/>
                                    <FieldLabel htmlFor="spontaneous-use-limit">時間制限を決める</FieldLabel>
                                </div>
                                <FieldDescription>＊決めないなら無制限（2分〜10時間）。参考値なので実際は柔軟にやりましょう</FieldDescription>
                                { useLimit && <DurationField id="spontaneous-time-limit" value={field.value} onChange={field.onChange} maxHours={10} aria-invalid={fieldState.invalid}/> }
                                { fieldState.invalid && <FieldError errors={[ fieldState.error ]}/> }
                            </Field>
                        ) }/>

                    </FieldGroup>
                </form>
                { message && <p role="alert" className="mt-4 text-sm text-destructive">{message}</p> }
            </CardContent>
            <CardFooter className="flex justify-between gap-2">
                <Button variant="outline" render={<Link href={`/project/${projectId}/dashboard`}/>} nativeButton={false}>戻る</Button>
                <Button type="submit" form="spontaneous-form" disabled={form.formState.isSubmitting}>開始</Button>
            </CardFooter>
        </Card>
    );

};

const TimerStep = ( { projectId, draft, token, onBack }: { projectId: string; draft: SpontaneousDraftInput; token: string; onBack: () => void } ) => {

    const [ choice, setChoice ] = useState<TimerChoice>( { mode: "pomodoro" } );
    const [ busy, setBusy ] = useState( false );
    const [ suggestion, setSuggestion ] = useState<TimerSuggestion | null>( null );
    const [ loadingSuggestion, setLoadingSuggestion ] = useState( true );
    // the user's own pick always wins over a suggestion that arrives later
    const pickedByUser = useRef( false );
    const requested = useRef( false );

    useEffect( () => {
        const last = loadLastTimerChoice();
        if( last ) setChoice( last );
    }, [] );

    useEffect( () => {
        if( requested.current ) return;
        requested.current = true;
        getSpontaneousTimerSuggestion( projectId, draft )
            .then( s => {
                setSuggestion( s );
                if( s && !pickedByUser.current ) setChoice( suggestionToChoice( s ) );
            } )
            .catch( () => undefined )
            .finally( () => setLoadingSuggestion( false ) );
    }, [ projectId, draft ] );

    const pick = ( next: TimerChoice ) => {
        pickedByUser.current = true;
        setChoice( next );
    };

    const start = async () => {
        setBusy( true );
        saveLastTimerChoice( choice );
        requestTimerNotificationPermission();
        const res = await startSpontaneousTask( projectId, draft, token, choice ).catch( e => {
            // redirect() is thrown on success
            if( isRedirect( e ) ) throw e;
            return { ok: false as const, message: "単発タスクを開始できませんでした" };
        } );
        if( res && !res.ok ) {
            toast.error( res.message );
            setBusy( false );
        }
    };

    return (
        <Card className="w-full max-w-2xl">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-2xl"><CheckCircle2 className="size-6 text-emerald-600"/> タイマーを選ぶ</CardTitle>
                <CardDescription>「{draft.task_name}」は目標につながるタスクです。どのリズムで進めますか？</CardDescription>
            </CardHeader>
            <CardContent>
                <TimerPicker value={choice} onChange={pick} suggestion={suggestion} loadingSuggestion={loadingSuggestion}/>
            </CardContent>
            <CardFooter className="flex justify-between gap-2">
                <Button variant="outline" onClick={onBack} disabled={busy}>内容を編集する</Button>
                <Button onClick={start} disabled={busy}>{ busy ? "開始中…" : "このタイマーで開始" }</Button>
            </CardFooter>
        </Card>
    );

};

export default SpontaneousTaskFlow;
