"use client"

import { cn } from "@/lib/utils";
import { TIMER_CONFIG, TIMER_MODE_INFO } from "@/lib/timer/config";
import { TIMER_MODES, type TimerChoice, type TimerMode } from "@/lib/timer/types";
import type { TimerSuggestion } from "@/lib/timer/suggest";
import { Check, X } from "lucide-react";

const LAST_CHOICE_KEY = "grinote:last-timer";

/** The last timer the user started with (per browser). */
export function loadLastTimerChoice(): TimerChoice | null {
    try {
        const raw = JSON.parse( localStorage.getItem( LAST_CHOICE_KEY ) ?? "null" );
        if( raw && ( TIMER_MODES as readonly string[] ).includes( raw.mode ) ) return raw as TimerChoice;
    } catch { /* storage blocked or bad JSON */ }
    return null;
}

export function saveLastTimerChoice( choice: TimerChoice ) {
    try { localStorage.setItem( LAST_CHOICE_KEY, JSON.stringify( choice ) ); } catch { /* ignore */ }
}

/** Flowtime: how long to focus before a break is suggested. */
export function FlowMinutes( { value, onChange }: { value: number; onChange: ( min: number ) => void } ) {

    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-white">休憩を提案するまでの集中時間</span>
            <div className="flex flex-wrap gap-1.5">
                {
                    TIMER_CONFIG.flowtime.suggestOptionsMin.map( min => (
                        <button
                            key={min}
                            type="button"
                            onClick={ () => onChange( min ) }
                            className={cn( "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50", value === min ? "bg-teal text-white" : "bg-surface-row text-white/85 hover:bg-surface-control" )}
                        >
                            { min >= 60 ? `${min / 60}時間` : `${min}分` }
                        </button>
                    ) )
                }
            </div>
        </div>
    );

}

/** Figma `Card / TimerOption` details: the intro, what the timer does, and what can / can't be done with it. */
export function TimerModeDetails( { mode }: { mode: TimerMode } ) {

    const info = TIMER_MODE_INFO[ mode ];

    return (
        <div className="flex flex-col gap-3 text-sm text-white">

            <p className="text-sm font-semibold text-teal">{info.pattern}</p>
            <p>{info.intro}</p>

            <ul className="list-disc pl-5 text-white/75">
                { info.features.map( f => <li key={f}>{f}</li> ) }
            </ul>

            <div className="grid gap-3 sm:grid-cols-2">
                <div>
                    <p className="mb-1 text-xs font-medium">できること</p>
                    <ul className="flex flex-col gap-1 text-xs">
                        { info.can.map( c => <li key={c} className="flex gap-1.5"><Check className="mt-px size-3.5 shrink-0 text-teal"/>{c}</li> ) }
                    </ul>
                </div>
                <div>
                    <p className="mb-1 text-xs font-medium">できないこと</p>
                    <ul className="flex flex-col gap-1 text-xs">
                        { info.cannot.map( c => <li key={c} className="flex gap-1.5"><X className="mt-px size-3.5 shrink-0 text-destructive"/>{c}</li> ) }
                    </ul>
                </div>
            </div>

            <p className="text-xs text-white/60">
                どのタイマーでも、いつでも「休憩する」「一時停止」「完成」ができます。タイマーの変更は休憩中だけ、1タスクにつき{TIMER_CONFIG.freeChanges}回まで（それ以降は変更するたびに記録がリセットされます）。
            </p>

        </div>
    );

}

interface Props {
    value: TimerChoice;
    onChange: ( choice: TimerChoice ) => void;
    /** modes that can't be picked (e.g. the current one when changing) */
    disabledModes?: TimerMode[];
    /** the suggested timer of the task (the spontaneous-task flow; the timer screen draws its own cards) */
    suggestion?: TimerSuggestion | null;
    loadingSuggestion?: boolean;
}

/** The four timers as chips, with the pattern of the picked one (Figma `ChangeTimer` / `StarterComplete` dialogs). */
const TimerPicker = ( { value, onChange, disabledModes = [], suggestion, loadingSuggestion = false }: Props ) => {

    const info = TIMER_MODE_INFO[ value.mode ];
    const flowMin = value.config?.flowSuggestMin ?? TIMER_CONFIG.flowtime.defaultSuggestMin;

    return (
        <div className="flex flex-col gap-3">

            { ( loadingSuggestion || suggestion ) && (
                <p className={cn( "text-xs text-white/70", loadingSuggestion && !suggestion && "shimmer" )} aria-live="polite">
                    { suggestion ? <><b className="text-[#72f3d4]">おすすめ：{ TIMER_MODE_INFO[ suggestion.mode ].label }</b> — { suggestion.reason }</> : "このタスクに合うタイマーを考えています…" }
                </p>
            ) }

            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="タイマー">
                {
                    TIMER_MODES.map( mode => {
                        const selected = value.mode === mode;
                        const disabled = disabledModes.includes( mode );
                        return (
                            <button
                                key={mode}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                disabled={disabled}
                                onClick={ () => onChange( mode === "flowtime" ? { mode, config: { flowSuggestMin: flowMin } } : { mode } ) }
                                className={cn(
                                    "cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                                    selected ? "bg-teal text-white" : "bg-surface-row text-white/90 hover:bg-surface-control",
                                    disabled && "cursor-not-allowed opacity-40 hover:bg-surface-row",
                                )}
                            >
                                { TIMER_MODE_INFO[ mode ].label }{ suggestion?.mode === mode && <span className="ml-1.5 rounded bg-white/20 px-1 py-px text-[10px]">おすすめ</span> }
                            </button>
                        );
                    } )
                }
            </div>

            <p className="text-xs text-white/70">{info.pattern}</p>

            { value.mode === "flowtime" && <FlowMinutes value={flowMin} onChange={ min => onChange( { mode: "flowtime", config: { flowSuggestMin: min } } ) }/> }

        </div>
    );

};

export default TimerPicker;
