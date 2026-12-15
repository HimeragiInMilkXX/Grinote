"use client";

import { useEffect } from "react";
import { useSetAtom } from "jotai";
import { assistantPageContextAtom, type AssistantPageContext } from "@/atoms/assistant_page_context_atom";

export function PhaseContext({ page, phaseId }: {
    page: Extract<AssistantPageContext["page"], "roadmap" | "tree" | "journey" | "phase_review" | "roadmap_counselling">;
    phaseId?: string;
}) {
    const setContext = useSetAtom(assistantPageContextAtom);

    useEffect(() => {
        const context = { page, viewed_phase_id: phaseId };
        setContext(context);
        return () => setContext(current => current === context ? { page: "other" } : current);
    }, [page, phaseId, setContext]);
    return null;
}
