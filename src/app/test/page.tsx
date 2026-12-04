import { notFound } from "next/navigation";
import { isTestPanelEnabled } from "@/lib/inventory/test-panel";
import { listTestProjects } from "@/lib/inventory/test-actions";
import { redirectIfNotAuthenticated } from "@/utils/redirectIfNotAuthenticated";
import InventoryTestPanel from "@/components/inventory/test/inventory-test-panel";

// read the gate at request time (ENABLE_TEST_PANEL can be set on a deploy)
export const dynamic = "force-dynamic";

/** Inventory simulation panel (development, or ENABLE_TEST_PANEL=1). */
export default async function TestPage() {

    if( !isTestPanelEnabled() ) notFound();

    await redirectIfNotAuthenticated( "/login" );

    const projects = await listTestProjects();

    return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
            <div>
                <h1 className="text-2xl font-bold">テストパネル（アイテム・報酬シミュレーション）</h1>
                <p className="text-sm text-muted-foreground">
                    開発環境（または ENABLE_TEST_PANEL=1）でのみ表示されます。変更は実際のデータに保存され、履歴には「テスト」として残ります。
                </p>
            </div>
            <InventoryTestPanel projects={projects}/>
        </div>
    );

}
