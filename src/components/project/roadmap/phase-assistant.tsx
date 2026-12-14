"use client";

import { useSetAtom } from "jotai";
import { assistantDrawerOpenAtom } from "@/components/assistant/assistant-drawer";
import { pendingAssistantPromptAtom, type PendingAssistantPrompt } from "@/atoms/pending_assistant_prompt_atom";

export function usePhaseAssistant() {
    const setPrompt = useSetAtom(pendingAssistantPromptAtom);
    const setOpen = useSetAtom(assistantDrawerOpenAtom);
    return (request: PendingAssistantPrompt) => {
        setPrompt(request);
        setOpen(true);
    };
}
