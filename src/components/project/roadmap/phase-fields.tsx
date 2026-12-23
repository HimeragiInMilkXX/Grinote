import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NO_AUTOFILL } from "@/lib/no-autofill";
import type { PhaseDraft } from "@/lib/phases/types";
import { cn } from "@/lib/utils";

export const EMPTY_PHASE_DRAFT: PhaseDraft = { title: "", description: "", objective: "", completion_criteria: "" };

const DIALOG_INPUT = "rounded-[5px] border-transparent bg-selected px-3 py-2 text-xs text-white placeholder:text-white/45 focus-visible:border-teal focus-visible:ring-0";
const ANGLED_INPUT = "w-full rounded-none border-0 border-b border-deep bg-transparent px-4 py-1.5 text-[clamp(.95rem,1.04vw,1.25rem)] font-medium text-white placeholder:text-white/45 outline-none transition-colors focus:border-teal disabled:opacity-60";

export function PhaseFields( { value, onChange, disabled, appearance = "dialog" }: {
    value: PhaseDraft;
    onChange: ( value: PhaseDraft ) => void;
    disabled?: boolean;
    appearance?: "dialog" | "angled";
} ) {

    if( appearance === "angled" ) {
        return (
            <fieldset className="flex min-w-0 flex-col gap-[clamp(1.25rem,3dvh,2rem)]" disabled={disabled}>
                <label className="grid min-w-0 gap-2 text-[clamp(1.05rem,1.25vw,1.5rem)] font-medium text-white">
                    フェーズ名
                    <input
                        required
                        maxLength={400}
                        placeholder="フェーズ名を入力"
                        value={value.title}
                        onChange={event => onChange( { ...value, title: event.target.value } )}
                        className={ANGLED_INPUT}
                        {...NO_AUTOFILL}
                    />
                </label>
                <label className="grid min-w-0 gap-2 text-[clamp(1.05rem,1.25vw,1.5rem)] font-medium text-white">
                    到達目標
                    <textarea
                        required
                        rows={2}
                        maxLength={4000}
                        placeholder="到達目標を入力"
                        value={value.objective}
                        onChange={event => onChange( { ...value, objective: event.target.value } )}
                        className={cn( ANGLED_INPUT, "resize-none leading-snug" )}
                        {...NO_AUTOFILL}
                    />
                </label>
                <label className="grid min-w-0 gap-2 text-[clamp(1.05rem,1.25vw,1.5rem)] font-medium text-white">
                    説明
                    <textarea
                        rows={3}
                        maxLength={4000}
                        placeholder="取り組む内容を入力"
                        value={value.description}
                        onChange={event => onChange( { ...value, description: event.target.value } )}
                        className={cn( ANGLED_INPUT, "resize-none leading-snug" )}
                        {...NO_AUTOFILL}
                    />
                </label>
                <label className="grid min-w-0 gap-2 text-[clamp(1.05rem,1.25vw,1.5rem)] font-medium text-white">
                    完了の目安
                    <textarea
                        rows={4}
                        maxLength={4000}
                        placeholder="完了条件を入力（改行ごとに番号が付きます）"
                        value={value.completion_criteria}
                        onChange={event => onChange( { ...value, completion_criteria: event.target.value } )}
                        className={cn( ANGLED_INPUT, "resize-none leading-snug" )}
                        {...NO_AUTOFILL}
                    />
                </label>
            </fieldset>
        );
    }

    return (
        <fieldset className="grid min-w-0 gap-2.5" disabled={disabled}>
            <label className="grid gap-1 text-xs font-medium text-white/85">
                フェーズ名
                <Input required maxLength={400} placeholder="例：基礎コードとアルペジオ" value={value.title} onChange={event => onChange( { ...value, title: event.target.value } )} className={DIALOG_INPUT}/>
            </label>
            <label className="grid gap-1 text-xs font-medium text-white/85">
                到達目標
                <Textarea required rows={2} maxLength={4000} placeholder="このフェーズで達成したいこと" value={value.objective} onChange={event => onChange( { ...value, objective: event.target.value } )} className={DIALOG_INPUT}/>
            </label>
            <label className="grid gap-1 text-xs font-medium text-white/85">
                説明
                <Textarea rows={2} maxLength={4000} placeholder="取り組む内容（任意）" value={value.description} onChange={event => onChange( { ...value, description: event.target.value } )} className={DIALOG_INPUT}/>
            </label>
            <label className="grid gap-1 text-xs font-medium text-white/85">
                完了の目安
                <Textarea rows={2} maxLength={4000} placeholder="完了条件（改行ごとに番号が付きます・任意）" value={value.completion_criteria} onChange={event => onChange( { ...value, completion_criteria: event.target.value } )} className={DIALOG_INPUT}/>
            </label>
        </fieldset>
    );

}
