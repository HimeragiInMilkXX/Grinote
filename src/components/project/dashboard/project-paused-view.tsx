"use client";

import { updateProjectLifecycle } from "@/app/project/[projectId]/(ready)/settings/lifecycle-actions";
import AppBackground from "@/components/layout/app-background";
import { confirmDialog } from "@/components/miscellaneous/confirm-dialog";
import HideProjectNav from "@/components/navigation/hide-project-nav";
import { Button } from "@/components/ui/button";
import type { ProjectStatus } from "@/lib/phases/types";
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const COPY: Record<Exclude<ProjectStatus, "active">, { title: string; lines: string[] }> = {
    paused: { title: "このプロジェクトは一時停止中です", lines: [ "一時停止中は新しいタスクや予定を始められません", "設定から再開でき、連続日数は維持されます" ] },
    completed: { title: "このプロジェクトは完了しています", lines: [ "設定から再開できます" ] },
    archived: { title: "このプロジェクトはアーカイブ済みです", lines: [ "設定から再開できます" ] },
};

const WATERMARKS = [
    { text: "GRINOTE GRINOTE", left: "19.7%", top: "55.6%" },
    { text: "UNAVAILABLE", left: "36.3%", top: "38.2%" },
] as const;

/** Figma `Page / Project / Dashboard / PausedOrCompleted`, for a paused, completed or archived project. */
export default function ProjectPausedView( { projectId, name, status, version }: { projectId: string; name: string; status: Exclude<ProjectStatus, "active">; version: number } ) {

    const router = useRouter();
    const request = useRef( crypto.randomUUID() );
    const [ busy, setBusy ] = useState( false );
    const [ error, setError ] = useState( "" );
    const copy = COPY[ status ];

    async function resume() {

        const ok = await confirmDialog( {
            title: "プロジェクトを再開しますか？",
            description: "再開すると、タスクや予定を始められるようになります。",
            confirmLabel: "再開する",
            cancelLabel: "キャンセル",
        } );
        if( !ok ) return;

        setBusy( true );
        setError( "" );

        try {

            const result = await updateProjectLifecycle( { projectId, version, requestId: request.current, status: "active" } );
            if( !result.ok ) setError( result.message );
            else router.refresh();

        } catch {

            setError( "通信エラーが発生しました。もう一度お試しください。" );

        } finally {

            setBusy( false );

        }

    }

    return (

        <main className="relative isolate h-dvh w-full overflow-hidden">

            <HideProjectNav/>
            <AppBackground watermarks={WATERMARKS}/>

            <Link href="/dashboard" aria-label="プロジェクト一覧へ" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
            </Link>

            <section className="absolute right-[5.5vw] bottom-[calc(50%-1dvh)] flex max-w-[min(32rem,70vw)] translate-y-[40%] flex-col items-end gap-[1.6dvh] text-right">

                <h1 className="text-[clamp(1.75rem,2.1vw,2.5rem)] leading-tight font-medium text-white wrap-anywhere"> {name} </h1>

                <p className="flex items-center gap-2 text-[clamp(1rem,1.25vw,1.5rem)] text-white">
                    <CircleAlert aria-hidden className="size-[1.3em] shrink-0 text-highlight"/>
                    {copy.title}
                </p>

                <div className="text-[clamp(.75rem,.83vw,1rem)] leading-snug text-white/65">
                    { copy.lines.map( line => <p key={line}>{line}</p> ) }
                </div>

                { error && <p role="alert" className="text-sm text-destructive">{error}</p> }

                <div className="mt-[1dvh] flex gap-[1vw]">
                    <Button size="lg" variant="secondary" className="h-[clamp(2.75rem,5.2dvh,3.5rem)] rounded-none px-[1.8vw] text-[clamp(1rem,1.25vw,1.5rem)] font-bold" nativeButton={false} render={<Link href={`/project/${projectId}/settings`}/>}> 設定を開く </Button>
                    <Button size="lg" className="h-[clamp(2.75rem,5.2dvh,3.5rem)] rounded-none px-[1.8vw] text-[clamp(1rem,1.25vw,1.5rem)] font-bold" onClick={resume} disabled={busy}> {busy ? "再開中…" : "再開する"} </Button>
                </div>

            </section>

        </main>

    );

}
