"use client"

import { Spinner } from "@/components/ui/spinner";
import { EVIDENCE_ACCEPT, EVIDENCE_GUIDANCE, EVIDENCE_KINDS, EVIDENCE_LIMITS, formatBytes, MAX_EVIDENCE, type EvidenceView } from "@/lib/journey/evidence";
import { REFLECTION_MAX_LENGTH, REFLECTION_QUESTIONS, type Reflection } from "@/lib/journey/reflection";
import { NO_AUTOFILL } from "@/lib/no-autofill";
import { cn } from "@/lib/utils";
import { AudioLines, ChevronLeft, ChevronRight, FileUp, Video, X } from "lucide-react";
import { useRef, useState, type DragEvent, type ReactNode } from "react";
import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { REPORT_BUTTON, ReportActions, ReportHeading } from "./report-scene";

/** A bordered notice (Figma `Banner / TaskReportDraftAndLocks`). */
export function ReportBanner( { tone, title, children, className }: { tone: "teal" | "amber" | "red"; title?: string; children: ReactNode; className?: string } ) {

    const tones = {
        teal: "border-teal/80 text-teal",
        amber: "border-warning/80 text-warning",
        red: "border-destructive/80 text-destructive",
    } as const;

    return (
        <div role={ tone === "red" ? "alert" : "status" } className={cn( "flex w-full flex-col gap-0.5 border bg-surface-subtle px-3 py-2", tones[ tone ], className )}>
            { title && <p className="text-[clamp(.75rem,.78vw,.95rem)] font-bold">{title}</p> }
            <p className="text-[clamp(.7rem,.73vw,.875rem)] leading-snug whitespace-pre-line text-white/85">{children}</p>
        </div>
    );

}

// ---------------------------------------------------------------------------------------------------------------------
// Step 1: 振り返り (Figma `Page / Task Report / Evaluation`)
// ---------------------------------------------------------------------------------------------------------------------

type EvaluationProps = {
    register: UseFormRegister<Reflection>;
    values: Partial<Reflection>;
    errors: FieldErrors<Reflection>;
    index: number;
    onIndex: ( index: number ) => void;
    onBlur: () => void;
    disabled: boolean;
    /** the report is analysed already: the edit comes back as a new analysis */
    editing: boolean;
    error: string | null;
    onSkip: () => void;
    onSubmit: () => void;
};

export function EvaluationStep( { register, values, errors, index, onIndex, onBlur, disabled, editing, error, onSkip, onSubmit }: EvaluationProps ) {

    const q = REFLECTION_QUESTIONS[ index ];
    const length = ( values[ q.key ] ?? "" ).length;
    const fieldError = errors[ q.key ]?.message;

    return (
        <>
            <ReportHeading title={ editing ? "振り返りを修正" : "振り返り" } className="max-w-[min(100%,32.6rem)]">
                うまくいかなかったことも大切な記録です。どれも任意ですが、書くほどAIが正確に評価し、記録も充実します。何も書かずに提出するとAIスコアは0になります
            </ReportHeading>

            <section aria-label={`質問 ${index + 1}`} className="mt-[3.2dvh] flex min-h-0 w-[min(100%,34.9rem)] flex-1 flex-col items-end gap-[1.5dvh]">

                <label htmlFor={`reflection-${q.key}`} className="text-right text-[clamp(1.1rem,1.25vw,1.5rem)] leading-[1.648] font-bold text-white">
                    { index + 1 }. { q.label } <span className="font-bold">（任意）</span>
                </label>
                <p className="text-right text-[clamp(.7rem,.73vw,.875rem)] leading-[1.24] text-white/37">{ q.hint }</p>

                <div className="flex min-h-0 w-full flex-1 flex-col">
                    { REFLECTION_QUESTIONS.map( ( item, i ) => (
                        <textarea
                            key={item.key}
                            id={`reflection-${item.key}`}
                            hidden={i !== index}
                            maxLength={REFLECTION_MAX_LENGTH}
                            placeholder={item.placeholder}
                            disabled={disabled}
                            aria-invalid={ !!errors[ item.key ] }
                            {...register( item.key, { onBlur } )}
                            {...NO_AUTOFILL}
                            className="min-h-32 w-full flex-1 resize-none bg-surface-row p-4 text-[clamp(.85rem,.9vw,1.05rem)] leading-relaxed text-white outline-none placeholder:text-xs placeholder:font-medium placeholder:text-white/30 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 aria-invalid:ring-2 aria-invalid:ring-destructive"
                        />
                    ) ) }
                </div>

                <div className="flex w-full items-center justify-between gap-3">
                    <span role={ fieldError ? "alert" : undefined } className="text-xs text-destructive">{ fieldError }</span>
                    <span className="text-xs text-white/50 tabular-nums">{ length } / { REFLECTION_MAX_LENGTH }</span>
                </div>

                <div className="flex w-full items-center justify-between">
                    <div className="flex items-center gap-3" role="tablist" aria-label="質問">
                        { REFLECTION_QUESTIONS.map( ( item, i ) => {
                            const answered = ( values[ item.key ] ?? "" ).trim().length > 0;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={i === index}
                                    aria-label={`質問${i + 1}${ answered ? "（記入済み）" : "" }`}
                                    onClick={ () => onIndex( i ) }
                                    className={cn(
                                        "flex size-[clamp(2rem,2.03vw,2.45rem)] cursor-pointer items-center justify-center rounded-full text-[clamp(.8rem,.83vw,1rem)] font-black text-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                                        i === index ? "border-2 border-teal bg-panel" : answered ? "bg-teal/40" : "bg-panel",
                                    )}
                                >{ i + 1 }</button>
                            );
                        } ) }
                    </div>
                    <div className="flex items-center gap-1 text-white">
                        <button type="button" aria-label="前の質問" disabled={index === 0} onClick={ () => onIndex( index - 1 ) } className="cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-30"><ChevronLeft className="size-6"/></button>
                        <button type="button" aria-label="次の質問" disabled={index === REFLECTION_QUESTIONS.length - 1} onClick={ () => onIndex( index + 1 ) } className="cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-30"><ChevronRight className="size-6"/></button>
                    </div>
                </div>

            </section>

            { error && <ReportBanner tone="red" title="エラー" className="mt-3 max-w-[min(100%,34.9rem)]">{error}</ReportBanner> }

            <ReportActions>
                <button type="button" disabled={disabled} onClick={onSkip} className={REPORT_BUTTON.dark}>スキップ</button>
                <button type="button" disabled={disabled} onClick={onSubmit} className={REPORT_BUTTON.teal}>提出</button>
            </ReportActions>
        </>
    );

}

// ---------------------------------------------------------------------------------------------------------------------
// Step 2: 証拠 (Figma `Page / Task Report / Evidence`)
// ---------------------------------------------------------------------------------------------------------------------

/** One of the three preview squares: the uploaded file (with a delete button) or an empty slot. */
function PreviewSquare( { item, uploadingName, deleting, disabled, onDelete }: { item?: EvidenceView; uploadingName?: string; deleting: boolean; disabled: boolean; onDelete: ( id: string ) => void } ) {

    return (
        <li className="relative min-h-0 flex-1 overflow-hidden bg-surface-row">
            { item && (
                <>
                    { item.url && item.kind === "image" && (
                        // signed URL of a private file: next/image can't optimise it
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.url} alt={item.name} className="size-full object-cover"/>
                    ) }
                    { item.url && item.kind === "video" && <video src={item.url} muted preload="metadata" className="size-full object-cover"/> }
                    { ( !item.url || item.kind === "audio" ) && (
                        <span className="flex size-full items-center justify-center text-white/70">{ item.kind === "audio" ? <AudioLines className="size-7"/> : <Video className="size-7"/> }</span>
                    ) }
                    <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-0.5 text-[10px] leading-tight text-white" title={`${item.name}（${formatBytes( item.size )}）`}>{ item.name }</span>
                    <button
                        type="button"
                        aria-label={`${item.name} を削除`}
                        title="削除"
                        disabled={disabled || deleting}
                        onClick={ () => onDelete( item.id ) }
                        className="absolute top-1 right-1 flex size-6 cursor-pointer items-center justify-center rounded-full bg-dark/85 text-white outline-none hover:bg-destructive focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                    >{ deleting ? <Spinner className="size-3.5"/> : <X className="size-3.5"/> }</button>
                </>
            ) }
            { !item && uploadingName && (
                <span className="flex size-full flex-col items-center justify-center gap-1 px-1 text-center text-[10px] text-white/70" role="status"><Spinner className="size-5"/><span className="w-full truncate">{uploadingName}</span></span>
            ) }
        </li>
    );

}

type EvidenceProps = {
    evidence: readonly EvidenceView[];
    uploading: readonly string[];
    deletingId: string | null;
    /** a run or another change is going on */
    busy: boolean;
    /** why uploading is off (shown in place of the drop zone) */
    disabledReason: string | null;
    error: string | null;
    onFiles: ( files: File[] ) => void;
    onDelete: ( id: string ) => void;
    onSkip: () => void;
    onSubmit: () => void;
    submitting: boolean;
};

export function EvidenceStep( { evidence, uploading, deletingId, busy, disabledReason, error, onFiles, onDelete, onSkip, onSubmit, submitting }: EvidenceProps ) {

    const input = useRef<HTMLInputElement>( null );
    const [ dragging, setDragging ] = useState( false );

    const remaining = Math.max( 0, MAX_EVIDENCE - evidence.length - uploading.length );
    const off = busy || !!disabledReason || remaining === 0;

    const pick = ( list: FileList | null ) => {
        const files = Array.from( list ?? [] );
        if( files.length ) onFiles( files );
    };

    const onDrop = ( e: DragEvent ) => {
        e.preventDefault();
        setDragging( false );
        if( !off ) pick( e.dataTransfer.files );
    };

    return (
        <>
            <ReportHeading title="証拠アップロード" className="w-full">
                写真・動画・音声を最大{MAX_EVIDENCE}件まで　AIが内容を確認して評価に使います
            </ReportHeading>

            <section aria-label="証拠" className="mt-[3.4dvh] flex min-h-0 w-full flex-1 flex-col items-end gap-[1.5dvh]">

                <h2 className="text-right text-[clamp(1.1rem,1.25vw,1.5rem)] leading-[1.648] font-bold text-white">クリックまたはドラッグ＆ドロップでファイルを追加</h2>
                <p className="text-right text-[clamp(.7rem,.73vw,.875rem)] leading-[1.24] text-white/37">あと{remaining}件追加できます（最大{MAX_EVIDENCE}件）　作業した画面、ノート、手元、完成したものが分かるものがおすすめです</p>

                <div className="flex min-h-0 w-full flex-1 gap-4">

                    <ul aria-label="アップロード済みの証拠" className="flex w-[clamp(4.5rem,5.2vw,6.25rem)] shrink-0 flex-col gap-4">
                        { Array.from( { length: MAX_EVIDENCE }, ( _, i ) => (
                            <PreviewSquare
                                key={ evidence[ i ]?.id ?? `empty-${i}` }
                                item={evidence[ i ]}
                                uploadingName={ evidence[ i ] ? undefined : uploading[ i - evidence.length ] }
                                deleting={ !!evidence[ i ] && deletingId === evidence[ i ].id }
                                disabled={busy}
                                onDelete={onDelete}
                            />
                        ) ) }
                    </ul>

                    { disabledReason ? (
                        <div className="flex min-h-32 min-w-0 flex-1 flex-col justify-center gap-1 border border-warning/70 bg-surface-subtle p-5 text-right">
                            <p className="text-[clamp(1rem,1.04vw,1.25rem)] font-bold text-warning">証拠のアップロード（利用不可）</p>
                            <p className="text-[clamp(.8rem,.83vw,1rem)] leading-relaxed text-white/80">{disabledReason}</p>
                        </div>
                    ) : (
                        <button
                            type="button"
                            disabled={off}
                            aria-label="ファイルを追加"
                            onClick={ () => input.current?.click() }
                            onDragOver={ e => { e.preventDefault(); if( !off ) setDragging( true ); } }
                            onDragLeave={ () => setDragging( false ) }
                            onDrop={onDrop}
                            className={cn(
                                "flex min-h-32 min-w-0 flex-1 flex-col items-center justify-center gap-2 border-[3px] border-dashed border-surface-dark bg-surface-row p-4 text-white/60 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                                off ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-surface-control",
                                dragging && "border-teal bg-surface-control",
                            )}
                        >
                            <FileUp className="size-8"/>
                            <span className="text-sm">{ remaining === 0 && uploading.length === 0 ? `上限の${MAX_EVIDENCE}件に達しました` : "ここにファイルをドロップ" }</span>
                        </button>
                    ) }

                </div>

                <input ref={input} type="file" multiple accept={EVIDENCE_ACCEPT} className="hidden" onChange={ e => { pick( e.target.files ); e.target.value = ""; } }/>

                <div className="w-full bg-[#5e3451] p-4 text-center text-[clamp(.65rem,.63vw,.75rem)] leading-[1.2645] font-medium text-white">
                    <p>{ EVIDENCE_KINDS.map( kind => {
                        const l = EVIDENCE_LIMITS[ kind ];
                        return `${l.label}：${[ ...new Set( l.ext.map( e => e.toUpperCase() ) ) ].join( "・" )}（${formatBytes( l.maxBytes )}まで）`;
                    } ).join( "／" ) }</p>
                    <p>{ EVIDENCE_GUIDANCE.privacy }</p>
                </div>

            </section>

            { error && <ReportBanner tone="red" title="エラー" className="mt-3">{error}</ReportBanner> }

            <ReportActions>
                <button type="button" disabled={busy || submitting} onClick={onSkip} className={REPORT_BUTTON.dark}>スキップ</button>
                <button type="button" disabled={busy || submitting} onClick={onSubmit} className={REPORT_BUTTON.teal}>{ submitting ? <Spinner className="size-5"/> : "提出" }</button>
            </ReportActions>
        </>
    );

}
