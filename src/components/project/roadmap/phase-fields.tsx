import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { PhaseDraft } from "@/lib/phases/types";

export const EMPTY_PHASE_DRAFT: PhaseDraft = { title: "", description: "", objective: "", completion_criteria: "" };

export function PhaseFields({ value, onChange, disabled }: {
    value: PhaseDraft;
    onChange: (value: PhaseDraft) => void;
    disabled?: boolean;
}) {
    return (
        <fieldset className="grid min-w-0 gap-3" disabled={disabled}>
            <label className="grid gap-1.5 text-sm font-medium">
                フェーズ名
                <Input required maxLength={400} value={value.title} onChange={event => onChange({ ...value, title: event.target.value })}/>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
                説明
                <Textarea maxLength={4000} value={value.description} onChange={event => onChange({ ...value, description: event.target.value })}/>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
                到達目標
                <Textarea required maxLength={4000} value={value.objective} onChange={event => onChange({ ...value, objective: event.target.value })}/>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
                完了の目安
                <Textarea maxLength={4000} value={value.completion_criteria} onChange={event => onChange({ ...value, completion_criteria: event.target.value })}/>
            </label>
        </fieldset>
    );
}
