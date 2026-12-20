"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import AssistantPageShell from "@/components/assistant/assistant-page-shell";
import { Chat } from "@/components/assistant/chat";
import { ChatProvider, useChatContext } from "@/providers/chat-provider";
import type { GatewayModel } from "@/lib/ai/models";
import { PhaseContext } from "./phase-context";
import { ManualRoadmapSetup } from "./manual-roadmap-setup";
import { usePhaseAssistant } from "./phase-assistant";

export const SETUP_PROMPT = "夢を叶えるための最初のロードマップを一緒に考えたいです。保存済みの夢を読んで、私の経験・使える時間や環境・最初に挑戦したいことを質問してください。フェーズ数（1〜3）も確認して、回答後に初期ロードマップを提案してください。";

function AutoSetup({ projectId }: { projectId: string }) {
    const ask = usePhaseAssistant();
    const { messages } = useChatContext();
    const started = useRef(false);
    useEffect(() => {
        if (started.current) return;
        started.current = true;
        // only once, and only when nothing has been said yet
        if (messages.length === 0) ask({ projectId, context: { page: "roadmap_counselling" }, text: SETUP_PROMPT }, { drawer: false });
    }, [ask, messages.length, projectId]);
    return null;
}

/** The counselling chat is its own conversation: it starts empty on every visit and is not shared with the drawer. */
export function RoadmapCounselling({ models, ...props }: CounsellingProps & { models: GatewayModel[] }) {
    return (
        <ChatProvider models={models} persist={false}>
            <CounsellingPage {...props}/>
        </ChatProvider>
    );
}

type CounsellingProps = {
    projectId: string;
    projectName: string;
    dream: string;
    mode: "setup" | "add" | "edit" | "plan";
    version: number;
};

function CounsellingPage({ projectId, projectName, dream, mode, version }: {
    projectId: string;
    projectName: string;
    dream: string;
    mode: "setup" | "add" | "edit" | "plan";
    version: number;
}) {
    return (
        <div className="flex h-dvh min-h-0 flex-col pt-14">
            <PhaseContext page="roadmap_counselling"/>
            {mode === "setup" && <AutoSetup projectId={projectId}/>}
            <header className="grid gap-2 border-b px-6 pb-3">
                <h1 className="text-lg font-semibold">ロードマップ相談</h1>
                <p className="line-clamp-2 text-sm text-muted-foreground wrap-anywhere">夢：{dream}</p>
                <div className="flex flex-wrap items-center gap-2">
                    {mode === "setup"
                        ? <><ManualRoadmapSetup projectId={projectId} version={version}/><span className="text-xs text-muted-foreground">AIと相談して作るか、自分で書いてAIに確認してもらえます。</span></>
                        : <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/project/${projectId}/roadmap`}/>}>ロードマップへ戻る</Button>}
                </div>
            </header>
            <AssistantPageShell>
                <Chat project_id={projectId} project_name={projectName} variant="page"/>
            </AssistantPageShell>
        </div>
    );
}
