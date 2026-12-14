import type { ProjectStatus } from "./types";

export const projectStatusLabel: Record<ProjectStatus, string> = {
    active: "進行中",
    paused: "一時停止中",
    completed: "完了",
    archived: "アーカイブ済み",
};

export const projectBlockedMessage: Record<Exclude<ProjectStatus, "active">, string> = {
    paused: "このプロジェクトは一時停止中です。設定から再開できます。",
    completed: "このプロジェクトは完了しています。設定から再開できます。",
    archived: "このプロジェクトはアーカイブ済みです。設定から再開できます。",
};
