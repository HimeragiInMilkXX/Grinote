import { describe, expect, it } from "vitest";
import { scoreToneOf, toJourneyCard } from "./card";
import type { JourneyEntry } from "./history";

const fmt = { formatWhen: ( iso: string ) => iso, formatMinutes: ( m: number, empty = "未設定" ) => m > 0 ? `${ Math.round( m ) }分` : empty };

const base = {
    recordId: 1, phaseId: null, nodeId: "n", spontaneous: false, taskName: "ワイヤーフレーム作成", taskDescription: null, startedAt: "", completedAt: "2026-11-24T11:50:00Z",
    durationMs: 0, estimatedMinutes: 45, actualMinutes: 36, xp: 91, breakdown: null, loot: null, timer: null, journal: null, miniTools: null, evidence: [],
} as unknown as JourneyEntry & { evidence: unknown[] };

const journal = ( over: Record<string, unknown> ) => ( { status: "confirmed", aiScore: 68, analysis: { conclusion: "よくできました。", evidence: [] }, clarifications: [], ...over } );

describe( "toJourneyCard", () => {

    it( "marks a record from before the journey as 旧バージョン with its explanation", () => {

        const card = toJourneyCard( base, fmt );
        expect( card.chip ).toEqual( { kind: "legacy", label: "旧バージョン" } );
        expect( card.line ).toBe( "この記録にはジャーニーレポートがありません（4.0以前）" );
        expect( card.facts ).toEqual( [ "予定 45分", "集中 36分" ] );

    } );

    it( "shows the AI score and the conclusion without its closing period", () => {

        const card = toJourneyCard( { ...base, journal: journal( {} ) } as unknown as typeof base, fmt );
        expect( card.chip ).toEqual( { kind: "score", label: "AI 68", tone: "mid" } );
        expect( card.line ).toBe( "よくできました" );

    } );

    it( "tells an empty report and a claim without AI apart", () => {

        const empty = toJourneyCard( { ...base, journal: journal( { status: "confirmed_without_ai", aiScore: 0, analysis: null } ) } as unknown as typeof base, fmt );
        expect( empty.chip.kind ).toBe( "empty" );

        const noAi = toJourneyCard( { ...base, journal: journal( { status: "confirmed_without_ai", aiScore: null, analysis: null } ) } as unknown as typeof base, fmt );
        expect( noAi.chip ).toEqual( { kind: "no_ai", label: "AI分析なし" } );
        expect( noAi.line ).toBe( "AI評価なしで完了（倍率 ×1.00）" );

    } );

    it( "adds the sessions, breaks and level to the facts", () => {

        const card = toJourneyCard( {
            ...base,
            timer: { sessions: 2, breaks: 1, breakMs: 300000 },
            breakdown: { before: { level: 1 }, after: { level: 2, totalXp: 254.4 } },
        } as unknown as typeof base, fmt );

        expect( card.facts ).toEqual( [ "予定 45分", "集中 36分（2セッション）", "休憩 1回・5分", "Lv.1 → Lv.2（累計 254 XP）" ] );

    } );

} );

describe( "scoreToneOf", () => {

    it( "grades the score", () => {

        expect( [ 80, 60, 20 ].map( scoreToneOf ) ).toEqual( [ "high", "mid", "low" ] );

    } );

} );
