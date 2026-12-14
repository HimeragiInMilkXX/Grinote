import { atom } from "jotai";
import type { AssistantPageContext } from "./assistant_page_context_atom";

export type PendingAssistantPrompt = {
    projectId: string;
    context: AssistantPageContext;
    text: string;
};

export const pendingAssistantPromptAtom = atom<PendingAssistantPrompt | null>(null);
