import type { AriaLabelConfig } from "@xyflow/react";

/**
 * Japanese screen-reader texts of React Flow (`ariaLabelConfig`). Only the texts are translated;
 * the React Flow attribution link stays (the library's license asks for it).
 */
export const FLOW_ARIA_LABELS: Partial<AriaLabelConfig> = {
    "node.a11yDescription.default": "Enterキーまたはスペースキーでノードを選択します。矢印キーで移動し、Escapeキーで選択を解除します。",
    "node.a11yDescription.keyboardDisabled": "Enterキーまたはスペースキーでノードを選択します。",
    "node.a11yDescription.ariaLiveMessage": ({ direction, x, y }) => `ノードを${{ ArrowUp: "上", ArrowDown: "下", ArrowLeft: "左", ArrowRight: "右" }[direction] ?? direction}へ移動しました。新しい位置：x ${x}、y ${y}`,
    "edge.a11yDescription.default": "Enterキーまたはスペースキーでエッジを選択します。",
    "controls.ariaLabel": "操作パネル",
    "controls.zoomIn.ariaLabel": "拡大",
    "controls.zoomOut.ariaLabel": "縮小",
    "controls.fitView.ariaLabel": "全体を表示",
    "controls.interactive.ariaLabel": "操作のロック切り替え",
    "minimap.ariaLabel": "ミニマップ",
    "handle.ariaLabel": "接続ハンドル",
};
