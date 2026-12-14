import Link from "next/link";
import { Button } from "@/components/ui/button";
import { phaseHref } from "@/lib/phases/roadmap";
import type { PhaseStatus } from "@/lib/phases/types";

export function PhaseSetupLink({ projectId }: { projectId: string }) {
    return (
        <section className="grid justify-items-start gap-3 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">ロードマップを作りましょう</h2>
            <p className="text-sm text-muted-foreground">最初のフェーズを決めると、ツリーでタスクを作成できます。</p>
            <Button nativeButton={false} render={<Link href={`${phaseHref(projectId, "roadmap")}?setup=1`}/>}>ロードマップへ</Button>
        </section>
    );
}

export function phaseViewNotice(status: PhaseStatus) {
    if (status === "completed") return "完了したフェーズ（閲覧のみ）";
    if (status === "upcoming") return "予定のフェーズです。開始するとタスクを作成できます。";
    if (status === "skipped") return "スキップしたフェーズ（閲覧のみ）";
    return null;
}
