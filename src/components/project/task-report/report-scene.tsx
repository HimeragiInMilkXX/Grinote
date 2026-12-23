"use client"

import AppBackground, { type Watermark } from "@/components/layout/app-background";
import { appMenuHiddenAtom } from "@/components/navigation/app-menu";
import HideProjectNav from "@/components/navigation/hide-project-nav";
import { cn } from "@/lib/utils";
import { useSetAtom } from "jotai";
import { Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";

/** Where the three big words of the task report sit (centres, % of the 1920×1080 artwork). */
const REPORT_WORD: Watermark = { text: "REPORT REPORT", left: "20.2%", top: "51.5%" };
const EVIDENCE_WORD: Watermark = { text: "EVIDENCE", left: "34.47%", top: "48.7%" };
const EVALUATION_WORD: Watermark = { text: "EVALUATION", left: "46.9%", top: "59.3%" };
const TASK_WORD: Watermark = { text: "TASK REPORT", left: "34.47%", top: "48.7%" };

/**
 * The report is three diagonal layers that peel off step by step: 振り返り (all three) → 証拠 (two) → AI分析 / 質問 (two,
 * `TASK REPORT`) → 結果 (one). Figma `Page / Task Report / …`.
 */
export const REPORT_STAGES = {
    evaluation: { layers: 3, watermarks: [ REPORT_WORD, EVIDENCE_WORD, EVALUATION_WORD ] },
    evidence: { layers: 2, watermarks: [ REPORT_WORD, EVIDENCE_WORD ] },
    outcome: { layers: 2, watermarks: [ REPORT_WORD, TASK_WORD ] },
    result: { layers: 1, watermarks: [ REPORT_WORD ] },
} as const satisfies Record<string, { layers: 1 | 2 | 3; watermarks: readonly Watermark[] }>;

export type ReportStage = keyof typeof REPORT_STAGES;

export type ReportPillItem = { label: string; onClick?: () => void; disabled?: boolean };

/** Figma `Container / タスクに戻る`: a small dark pill with a return arrow. */
function ReportPill( { label, onClick, disabled }: ReportPillItem ) {

    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="flex h-[clamp(1.9rem,3.15dvh,2.125rem)] cursor-pointer items-center gap-1 bg-dark px-2 text-[clamp(.75rem,.73vw,.875rem)] font-medium whitespace-nowrap text-white outline-none transition-colors hover:bg-deep focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40"
        >
            <Undo2 aria-hidden className="size-5"/>
            {label}
        </button>
    );

}

type SceneProps = {
    stage: ReportStage;
    /** the return pills, left to right */
    pills: readonly ReportPillItem[];
    projectId: string;
    /** width classes of the right-aligned column of this step */
    columnClassName?: string;
    /** a line under the pills: the task and what was recorded for it */
    summary?: ReactNode;
    children: ReactNode;
};

/**
 * The scene of every step of the task report: the layered plum background with its words, the flame logo, the return
 * pills at the top right, and a right-aligned column for the step (no sidebar, no menu, like the Figma frames).
 */
export default function ReportScene( { stage, pills, projectId, columnClassName, summary, children }: SceneProps ) {

    const { layers, watermarks } = REPORT_STAGES[ stage ];
    const setAppMenuHidden = useSetAtom( appMenuHiddenAtom );

    useEffect( () => {
        setAppMenuHidden( true );
        return () => setAppMenuHidden( false );
    }, [ setAppMenuHidden ] );

    return (

        <div className="relative isolate h-dvh w-full overflow-hidden bg-plum">

            <HideProjectNav/>

            <AppBackground layers={layers} watermarks={watermarks}/>

            <Link href={`/project/${projectId}/dashboard`} aria-label="ダッシュボードへ" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
            </Link>

            <nav aria-label="戻る" className="absolute top-[5.6dvh] right-[5vw] z-10 flex gap-[.9vw]">
                { pills.map( pill => <ReportPill key={pill.label} {...pill}/> ) }
            </nav>

            { summary && <div className="absolute top-[11dvh] right-[5vw] z-10 max-w-[min(60vw,48rem)] text-right text-[clamp(.65rem,.68vw,.8rem)] leading-snug text-white/60">{summary}</div> }

            <main className={cn( "absolute inset-y-0 right-[5vw] flex flex-col items-end pt-[14.6dvh] pb-[15dvh]", columnClassName )}>
                {children}
            </main>

        </div>

    );

}

/** Figma heading + sentence of a step (48px / 20px, right aligned). */
export function ReportHeading( { title, children, className }: { title: string; children?: ReactNode; className?: string } ) {

    return (
        <div className={cn( "flex shrink-0 flex-col items-end gap-[1.8dvh] text-right font-medium text-white", className )}>
            <h1 className="text-[clamp(1.75rem,2.5vw,3rem)] leading-tight">{title}</h1>
            { children && <p className="text-[clamp(.85rem,1.04vw,1.25rem)] leading-[1.648]">{children}</p> }
        </div>
    );

}

const ACTION = "flex h-[clamp(2.75rem,5.2dvh,3.5rem)] min-w-0 flex-1 cursor-pointer items-center justify-center px-3 text-[clamp(1rem,1.25vw,1.5rem)] font-medium whitespace-nowrap text-white outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40";

export const REPORT_BUTTON = {
    dark: `${ACTION} bg-dark hover:bg-deep`,
    teal: `${ACTION} bg-teal hover:bg-teal/85`,
} as const;

/** The big action buttons at the bottom of a step (Figma 211×56, 26px apart). */
export function ReportActions( { children, className }: { children: ReactNode; className?: string } ) {

    return <div className={cn( "mt-auto flex w-full max-w-[min(100%,28rem)] shrink-0 gap-[1.35vw] pt-[2dvh]", className )}>{children}</div>;

}
