import { Bell, Bot, Cat, FolderOpen, House, Info, User, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

/**
 * The 7 rows of Figma `Panel / MainDrawer` (`Page / Global / ProjectList`, 2009:9831), shared by the app menu and the
 * signed-out menu. `soon` rows have no page yet (Missing Design): they are enabled and answer with a toast (Q22).
 */
export const DRAWER_ITEMS: readonly { key: string; label: string; icon: LucideIcon; href?: string; soon?: true }[] = [
    { key: "account", label: "アカウント", icon: User, href: "/account" },
    { key: "projects", label: "プロジェクト", icon: FolderOpen, href: "/dashboard" },
    { key: "news", label: "お知らせ", icon: Bell, soon: true },
    { key: "assistant", label: "アシスタント", icon: Bot, soon: true },
    { key: "characters", label: "キャラクター", icon: Cat, soon: true },
    { key: "contact", label: "問い合わせ", icon: Info, soon: true },
    { key: "top", label: "サイトトップ", icon: House, href: "/" },
];

export function comingSoon() {

    toast( "準備中です", { position: "top-center" } );

}
