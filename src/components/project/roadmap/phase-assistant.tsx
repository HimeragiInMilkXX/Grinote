"use client";

import { useSetAtom } from "jotai";
import { assistantDrawerOpenAtom } from "@/components/assistant/assistant-drawer";
import { pendingAssistantPromptAtom, type PendingAssistantPrompt } from "@/atoms/pending_assistant_prompt_atom";

export function usePhaseAssistant() {
    const setPrompt = useSetAtom(pendingAssistantPromptAtom);
    const setOpen = useSetAtom(assistantDrawerOpenAtom);
    /** `drawer: false` queues the prompt without opening the drawer (the counselling page shows the chat itself). */
    return (request: PendingAssistantPrompt, options: { drawer?: boolean } = {}) => {
        setPrompt(request);
        if (options.drawer !== false) setOpen(true);
    };
}
