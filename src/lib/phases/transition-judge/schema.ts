import { z } from "zod";

export const modelJudgeSchema = z.object({
    accepted: z.boolean().describe("true only when the evidence supports the chosen way forward."),
    reason: z.string().describe("Short Japanese explanation of the verdict, based on the recorded work."),
    missing: z.array(z.string()).describe("What is missing or unproven (Japanese). Empty when accepted."),
    suggestions: z.array(z.string()).describe("Concrete things the user can do before asking again (Japanese)."),
});

export type PhaseJudgement = { accepted: boolean; reason: string; missing: string[]; suggestions: string[] };

const list = ( items: string[] ) => items.map( item => item.trim().slice( 0, 400 ) ).filter( Boolean ).slice( 0, 6 );

/** Normalizes the model's verdict. Null when unusable. A rejection always carries a reason. */
export function normalizeJudgement( raw: unknown ): PhaseJudgement | null {

    const parsed = modelJudgeSchema.safeParse( raw );
    if( !parsed.success ) return null;

    const reason = parsed.data.reason.trim().slice( 0, 1200 );
    const missing = list( parsed.data.missing );
    const suggestions = list( parsed.data.suggestions );

    if( !parsed.data.accepted && !reason && missing.length === 0 ) return null;

    return {
        accepted: parsed.data.accepted,
        reason: reason || ( parsed.data.accepted ? "記録された作業から、この進め方で問題ないと判断しました。" : "判定の理由を確認してください。" ),
        missing: parsed.data.accepted ? [] : missing,
        suggestions: parsed.data.accepted ? [] : suggestions,
    };

}
