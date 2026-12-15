export function roadmapError(code: string) {
    const messages: Record<string, string> = {
        roadmap_version_conflict: "別の画面でロードマップが更新されました。最新の内容を確認して、もう一度お試しください。",
        invalid_project_status: "この状態には変更できません。",
        invalid_project_dream: "夢を1〜4000文字で入力してください。",
        project_use_phase_review: "進行中のフェーズを振り返ってからプロジェクトを完了してください。",
        project_not_active: "作業を再開してから変更してください。",
        project_active_task: "実行中のタスクまたは未提出のレポートを先に完了してください。",
        phase_already_active: "すでに進行中のフェーズがあります。",
        upcoming_phase_not_found: "変更できるのは予定のフェーズです。",
        phase_not_active: "進行中のフェーズを選んでください。",
        phase_not_ready: "未完了のタスクがあります。手動で振り返りを始めることもできます。",
        roadmap_already_exists: "ロードマップはすでに作成されています。",
        roadmap_required: "先にロードマップを作成してください。",
        project_not_found: "プロジェクトが見つかりません。",
        obsolete_expansion_invitation: "ロードマップが更新されたため、この案内は終了しました。",
        phase_expansion_not_eligible: "フェーズを追加するには、先に1つ以上のフェーズを完了してください。",
        skipped_phase_not_found: "スキップ済みのフェーズが見つかりません。",
        phase_ai_limit_reached: "今日のAI確認の回数に達しました。明日もう一度お試しください。",
        saved_chats_limit_reached: "保存できるチャットは3件までです。不要なものを削除してください。",
    };
    const conflict = code === "roadmap_version_conflict";
    if (!Object.hasOwn(messages, code)) console.error("[roadmap]", code);
    return { ok: false as const, conflict, message: Object.hasOwn(messages, code) ? messages[code] : "ロードマップを更新できませんでした。入力を確認して、もう一度お試しください。" };
}
