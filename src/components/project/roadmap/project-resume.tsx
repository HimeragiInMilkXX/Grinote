"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { updateProjectLifecycle } from "@/app/project/[projectId]/(ready)/settings/lifecycle-actions";

export function ProjectResume({ projectId, version }: { projectId: string; version: number }) {
    const router = useRouter();
    const request = useRef(crypto.randomUUID());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    return (
        <div className="grid justify-items-start gap-2">
            <Button disabled={busy} onClick={async () => {
                setBusy(true);
                setError("");
                try {
                    const result = await updateProjectLifecycle({ projectId, version, requestId: request.current, status: "active" });
                    if (!result.ok) setError(result.message);
                    else router.refresh();
                } catch {
                    setError("通信エラーが発生しました。もう一度お試しください。");
                } finally {
                    setBusy(false);
                }
            }}>{busy ? "再開中…" : "再開する"}</Button>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
    );
}
