"use client"

import EvidenceGallery from "@/components/project/evidence/evidence-gallery";
import { Spinner } from "@/components/ui/spinner";
import { NEXT_ACTION_LABELS, RUBRIC, RUBRIC_KEYS, type JourneyAnalysis } from "@/lib/journey/analysis";
import type { EvidenceView } from "@/lib/journey/evidence";
import { VERIFICATION_LABELS, type JournalView } from "@/lib/journey/journal";
import { CLARIFICATION_ANSWER_MAX_LENGTH, REFLECTION_QUESTIONS, type Reflection } from "@/lib/journey/reflection";
import { stripTrailingPeriods } from "@/lib/text/trailing-period";
import { NO_AUTOFILL } from "@/lib/no-autofill";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { REPORT_BUTTON, ReportActions, ReportHeading } from "./report-scene";
import { ReportBanner } from "./report-steps";

// ---------------------------------------------------------------------------------------------------------------------
// Result (Figma `Page / Task Report / Report`)
// ---------------------------------------------------------------------------------------------------------------------

/** A scored line of the rubric: label, bar, "23/30" and the AI's reason. */
function ScoreRow( { label, score, max, reason }: { label: string; score: number; max: number; reason: string } ) {

    return (
        <div className="flex flex-col items-end gap-3">
            <h3 className="text-[clamp(1.1rem,1.25vw,1.5rem)] leading-[1.648] font-medium text-white">{label}</h3>
            <div className="flex w-full items-center gap-[13px]">
                <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={score} className="h-[18px] flex-1 overflow-hidden rounded-full bg-white">
                    <div className="h-full rounded-full bg-teal" style={{ width: `${max ? score / max * 100 : 0}%` }}/>
                </div>
                <span className="text-[clamp(1.1rem,1.25vw,1.5rem)] whitespace-nowrap text-white tabular-nums"><b className="font-semibold text-teal">{score}</b>/{max}</span>
            </div>
            { reason && <p className="w-full text-right text-[clamp(.7rem,.73vw,.875rem)] leading-[1.24] text-white/37">{ stripTrailingPeriods( reason ) }</p> }
        </div>
    );

}

/** A text section of the analysis under the scores. */
function TextRow( { label, children }: { label: string; children: ReactNode } ) {

    return (
        <div className="flex flex-col items-end gap-2">
            <h3 className="text-[clamp(1.1rem,1.25vw,1.5rem)] leading-[1.648] font-medium text-white">{label}</h3>
            <div className="w-full text-right text-[clamp(.8rem,.83vw,1rem)] leading-relaxed whitespace-pre-wrap text-white/75">{children}</div>
        </div>
    );

}

type ResultProps = {
    analysis: JourneyAnalysis;
    evidence: readonly EvidenceView[];
    spontaneousRelevance: JournalView[ "goalRelevance" ];
    unanalysedCount: number;
    runsUsed: number;
    runsMax: number;
    busy: boolean;
    deletingId: string | null;
    error: string | null;
    onDeleteEvidence: ( id: string ) => void;
    onEdit: () => void;
    onReanalyse: () => void;
    onConfirm: () => void;
};

export function ResultStep( { analysis, evidence, spontaneousRelevance, unanalysedCount, runsUsed, runsMax, busy, deletingId, error, onDeleteEvidence, onEdit, onReanalyse, onConfirm }: ResultProps ) {

    const list = useRef<HTMLDivElement>( null );
    const [ moreBelow, setMoreBelow ] = useState( true );
    const runsLeft = Math.max( 0, runsMax - runsUsed );

    const check = useCallback( ( el: HTMLDivElement | null ) => {
        if( !el ) return;
        setMoreBelow( el.scrollHeight - el.scrollTop - el.clientHeight > 8 );
    }, [] );

    const hasEvidence = evidence.length > 0 || ( analysis.evidence?.length ?? 0 ) > 0;

    return (
        <>
            <ReportHeading title="AI分析レポート" className="w-full">
                内容を確認してください　確定すると経験値を受け取り、ジャーニーに記録されます
            </ReportHeading>

            <p className="mt-[3.4dvh] flex shrink-0 items-baseline gap-4 text-white" aria-label={`AIによる評価 ${analysis.score} / 100`}>
                <span className="text-[clamp(1.5rem,2.5vw,3rem)] leading-tight font-semibold">AIによる評価（努力重視）</span>
                <span className="text-[clamp(1.5rem,2.5vw,3rem)]"><b className="text-[clamp(3rem,5vw,6rem)] leading-none font-semibold text-teal tabular-nums">{analysis.score}</b> / 100</span>
            </p>

            <div className="mt-[1.6dvh] flex min-h-0 w-full flex-1 gap-[2.7vw]">

                {/* Figma `Container / スクロールして全体を見る` */}
                <div aria-hidden className={cn( "hidden shrink-0 items-end gap-2 pb-1 transition-opacity lg:flex", !moreBelow && "opacity-0" )}>
                    <span className="[writing-mode:vertical-rl] rotate-180 text-[clamp(.7rem,.73vw,.875rem)] font-medium text-white/20">スクロールして全体を見る</span>
                    <span className="flex flex-col gap-3 text-white/20">{ Array.from( { length: 8 }, ( _, i ) => <ChevronDown key={i} className="size-6"/> ) }</span>
                </div>

                <div
                    ref={ el => { list.current = el; check( el ); } }
                    onScroll={ e => check( e.currentTarget ) }
                    tabIndex={0}
                    aria-label="AI分析の内容"
                    className="flex min-h-0 flex-1 flex-col gap-[3.4dvh] overflow-y-auto pr-1 outline-none [scrollbar-width:none] focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-scrollbar]:hidden"
                >

                    { RUBRIC_KEYS.map( key => {
                        const item = analysis.rubric[ key ];
                        return <ScoreRow key={key} label={RUBRIC[ key ].label} score={item.score} max={item.max} reason={item.reason}/>;
                    } ) }

                    <TextRow label="やったこと・学んだこと">{ stripTrailingPeriods( analysis.did ) }</TextRow>
                    { analysis.achieved && <TextRow label="達成したこと">{ stripTrailingPeriods( analysis.achieved ) }</TextRow> }
                    { analysis.struggles && <TextRow label="苦労したところ">{ stripTrailingPeriods( analysis.struggles ) }</TextRow> }

                    { analysis.nextActions.length > 0 && (
                        <TextRow label="次のアクション">
                            <ul className="flex flex-col items-end gap-1.5">
                                { analysis.nextActions.map( ( action, i ) => (
                                    <li key={i} className="flex items-baseline gap-2">
                                        <span>{ stripTrailingPeriods( action.detail ) }</span>
                                        <span className="shrink-0 rounded-md bg-surface-row px-1.5 py-0.5 text-xs text-white">{ NEXT_ACTION_LABELS[ action.kind ] }</span>
                                    </li>
                                ) ) }
                            </ul>
                        </TextRow>
                    ) }

                    { analysis.evidenceSummary && <TextRow label="証拠から分かったこと">{ stripTrailingPeriods( analysis.evidenceSummary ) }</TextRow> }

                    { hasEvidence && (
                        <TextRow label="証拠とAIのレポート">
                            <div className="text-left">
                                <EvidenceGallery
                                    items={evidence}
                                    reports={analysis.evidence}
                                    pendingLabel="まだ分析されていません（再分析すると評価に使われます）"
                                    onDelete={onDeleteEvidence}
                                    deletingId={deletingId}
                                    disabled={busy}
                                />
                            </div>
                        </TextRow>
                    ) }

                    { spontaneousRelevance?.relevant && <TextRow label="目標との関連：OK">{ stripTrailingPeriods( spontaneousRelevance.reason ) }</TextRow> }

                    <TextRow label="まとめ">{ stripTrailingPeriods( analysis.conclusion ) }</TextRow>

                    <p className="text-right text-[clamp(.65rem,.68vw,.8rem)] leading-relaxed text-white/45">
                        { VERIFICATION_LABELS[ analysis.verification ] }。{ analysis.verification === "evidence"
                            ? `AI（${ analysis.model }）がアップロードされた証拠と振り返りをもとに推定した評価です。AIの見立てには誤りが含まれることがあります。`
                            : `AI（${ analysis.model }）が振り返りをもとに推定した評価です。自己申告のため、内容の正しさは確認していません。` }
                    </p>

                </div>

            </div>

            <div className="mt-3 flex w-full flex-col gap-2">
                { unanalysedCount > 0 && <ReportBanner tone="red" title="未分析の証拠ファイルがあります">確定する前に、もう一度AI分析を実行してください。分析のあとに追加した証拠は、「再分析」で分析するか、削除してから確定できます</ReportBanner> }
                { runsLeft <= 0 && <ReportBanner tone="amber" title={`AI分析の上限回数（${runsUsed}/${runsMax}回）に達しました`}>現在の分析結果でレポートを確定してください</ReportBanner> }
                { error && <ReportBanner tone="red" title="エラー">{error}</ReportBanner> }
            </div>

            <ReportActions className="max-w-[min(100%,42.8rem)]">
                <button type="button" disabled={busy} onClick={onEdit} className={REPORT_BUTTON.dark}>修正する</button>
                <button type="button" disabled={busy || runsLeft <= 0} onClick={onReanalyse} className={REPORT_BUTTON.dark} aria-label={`再分析（${runsUsed}/${runsMax}回使用）`}>
                    <span>再分析<span className="text-[clamp(.65rem,.73vw,.875rem)]">（{runsUsed}/{runsMax}）</span></span>
                </button>
                <button type="button" disabled={busy || unanalysedCount > 0} onClick={onConfirm} className={REPORT_BUTTON.teal} aria-label="確認して経験値を受け取る">確認</button>
            </ReportActions>
        </>
    );

}

// ---------------------------------------------------------------------------------------------------------------------
// Analysing, questions, failure (Figma `Analyzing`, `ClarifyAndCounter`, `FailedClaimWithoutAI`)
// ---------------------------------------------------------------------------------------------------------------------

/** Figma `Analyzing`: a card in the middle of the page. */
export function AnalyzingView( { evidenceCount, counter }: { evidenceCount: number; counter: number } ) {

    const extras = [ evidenceCount > 0 ? `証拠ファイル ${evidenceCount}件` : null, counter > 0 ? `ミニツール記録（カウンター ${counter}回）` : null ].filter( Boolean );

    return (
        <div role="status" className="my-auto flex w-[min(100%,42rem)] flex-col items-center gap-3 rounded-lg bg-dark px-8 py-14 text-center">
            <Spinner className="size-10 text-teal"/>
            <p className="text-[clamp(1rem,1.04vw,1.25rem)] font-bold text-white">{ evidenceCount > 0 ? "AIが振り返りと証拠を分析しています…" : "AIが振り返りを分析しています…" }</p>
            <p className="text-[clamp(.7rem,.73vw,.875rem)] text-white/55">
                { extras.length > 0 ? `${extras.join( "・" )}もあわせて確認しています` : "ローカルのAIでは1〜2分かかることがあります" }
                { evidenceCount > 0 && "（動画・音声があると数分かかることがあります）" }
            </p>
        </div>
    );

}

/** An analysis started in another tab is still running. */
export function BusyView( { evidenceCount }: { evidenceCount: number } ) {

    return (
        <div className="my-auto flex w-[min(100%,42rem)] flex-col items-center gap-3 rounded-lg bg-dark px-8 py-12 text-center">
            <Spinner className="size-10 text-teal"/>
            <p className="text-[clamp(1rem,1.04vw,1.25rem)] font-bold text-white">{ evidenceCount > 0 ? "AIが振り返りと証拠を分析しています…" : "AIが振り返りを分析しています…" }</p>
            <p className="text-[clamp(.7rem,.73vw,.875rem)] text-white/55">別の画面でAIが分析中です。終わったら再読み込みしてください</p>
            <button type="button" onClick={ () => window.location.reload() } className="mt-2 h-10 cursor-pointer bg-deep px-6 text-sm font-medium text-white outline-none hover:bg-deep/70 focus-visible:ring-3 focus-visible:ring-ring/50">再読み込み</button>
        </div>
    );

}

type ClarifyProps = {
    /** questions waiting for an answer */
    questions: readonly string[];
    answers: readonly string[];
    onAnswer: ( index: number, value: string ) => void;
    /** the app's own counter question (no model round) */
    counter: boolean;
    /** model rounds used so far (the one asked now included) and the limit */
    round: number;
    maxRounds: number;
    reflection: Partial<Reflection>;
    evidence: readonly EvidenceView[];
    busy: boolean;
    error: string | null;
    onSkip: () => void;
    onSubmit: () => void;
};

export function ClarifyView( { questions, answers, onAnswer, counter, round, maxRounds, reflection, evidence, busy, error, onSkip, onSubmit }: ClarifyProps ) {

    return (
        <>
            <ReportHeading title={ counter ? "カウンターについて" : `もう少し教えてください（${Math.min( round, maxRounds )}/${maxRounds}）` } className="w-full">
                { counter
                    ? "ミニツールのカウンターを使っていました。AIが評価の参考にするため、何を数えたのか教えてください。書けない場合は「これ以上書けない」を押してください"
                    : "より正確な評価のため、AIから確認の質問があります。書けない場合は「これ以上書けない」を押してください" }
            </ReportHeading>

            <section aria-label="質問" className="-mx-[5px] mt-[4dvh] flex min-h-0 w-[calc(100%+10px)] max-w-[calc(min(100%,41.5rem)+10px)] flex-1 flex-col gap-[3dvh] overflow-y-auto px-[5px] py-[5px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                { questions.map( ( question, i ) => (
                    <div key={i} className="flex flex-col items-end gap-2">
                        <label htmlFor={`clarify-${i}`} className="text-right text-[clamp(1rem,1.15vw,1.4rem)] leading-snug font-medium text-white">{ stripTrailingPeriods( question ) }</label>
                        <textarea
                            id={`clarify-${i}`}
                            rows={3}
                            maxLength={CLARIFICATION_ANSWER_MAX_LENGTH}
                            disabled={busy}
                            value={answers[ i ] ?? ""}
                            onChange={ e => onAnswer( i, e.target.value ) }
                            {...NO_AUTOFILL}
                            className="min-h-[clamp(4.5rem,11dvh,7rem)] w-full resize-none bg-surface-row p-4 text-[clamp(.85rem,.9vw,1.05rem)] leading-relaxed text-white outline-none placeholder:text-white/30 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
                        />
                    </div>
                ) ) }

                <details className="text-right text-sm text-white/70">
                    <summary className="cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50">自分のレポートを見る</summary>
                    <dl className="mt-2 flex flex-col gap-2 text-right">
                        { REFLECTION_QUESTIONS.map( q => (
                            <div key={q.key}>
                                <dt className="text-xs font-medium text-white/55">{ q.label }</dt>
                                <dd className="whitespace-pre-wrap text-white/85">{ stripTrailingPeriods( reflection[ q.key ] ) || "—" }</dd>
                            </div>
                        ) ) }
                    </dl>
                    { evidence.length > 0 && <div className="mt-3 text-left"><EvidenceGallery items={evidence}/></div> }
                </details>

            </section>

            { error && <ReportBanner tone="red" title="エラー" className="mt-3 max-w-[min(100%,41.5rem)]">{error}</ReportBanner> }

            <ReportActions className="max-w-[min(100%,28rem)]">
                <button type="button" disabled={busy} onClick={onSkip} className={`${REPORT_BUTTON.dark} flex-[1.3]`}>これ以上書けない</button>
                <button type="button" disabled={busy || answers.some( a => !a.trim() )} onClick={onSubmit} className={REPORT_BUTTON.teal}>回答して分析</button>
            </ReportActions>
        </>
    );

}

type FailedProps = {
    spontaneous: boolean;
    busy: boolean;
    error: string | null;
    onRetry: () => void;
    onClaimWithoutAi: () => void;
};

export function FailedView( { spontaneous, busy, error, onRetry, onClaimWithoutAi }: FailedProps ) {

    return (
        <>
            <div className="my-auto flex w-full flex-col items-end gap-[2.4dvh]">

                <ReportHeading title="AI分析を完了できませんでした" className="w-full">
                    { spontaneous
                        ? "もう一度試してください。単発タスクは、AIが目標との関連を確認できないと経験値を受け取れません"
                        : "もう一度分析するか、AIなしで経験値を受け取れます（AI評価ボーナスなし・×1.00）" }
                </ReportHeading>

                { !spontaneous && (
                    <p className="w-full max-w-[min(100%,41.5rem)] bg-surface-row px-4 py-3 text-right text-[clamp(.75rem,.83vw,1rem)] text-white/75">AIなしで受け取る場合：AIスコアなし（倍率 ×1.00）・あとから再分析はできません</p>
                ) }

                { error && <ReportBanner tone="red" title="エラー" className="max-w-[min(100%,41.5rem)]">{error}</ReportBanner> }

                <div className="flex w-full max-w-[min(100%,28rem)] gap-[1.35vw]">
                    { !spontaneous && <button type="button" disabled={busy} onClick={onClaimWithoutAi} className={REPORT_BUTTON.dark}>AIなしで受け取る</button> }
                    <button type="button" disabled={busy} onClick={onRetry} className={REPORT_BUTTON.teal}>もう一度分析する</button>
                </div>

            </div>
        </>
    );

}
