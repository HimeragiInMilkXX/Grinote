/** Rule violations of inventory actions, with the Japanese message shown to the user. */

export type InventoryErrorCode =
    | "unknown_item"
    | "not_enough"
    | "bad_quantity"
    | "recipe_locked"
    | "undiscovered"
    | "effect_active"
    | "category_required"
    | "nothing_to_reset"
    | "no_streak_loss"
    | "streak_already_restored"
    | "bad_claim"
    | "already_claimed"
    | "conflict";

export const INVENTORY_ERROR_MESSAGES: Record<InventoryErrorCode, string> = {
    unknown_item: "そのアイテムは存在しません。",
    not_enough: "アイテムが足りません。",
    bad_quantity: "個数が正しくありません。",
    recipe_locked: "このレシピはまだ覚えていません。",
    undiscovered: "対応する「発見」がまだないため、このアイテムは使えません。",
    effect_active: "この効果はすでに発動中です（重ねがけはできません）。",
    category_required: "満腹度を戻すカテゴリを選んでください。",
    nothing_to_reset: "戻せる満腹度がありません。",
    no_streak_loss: "取り戻せる連続日数がありません（2日以上の連続が途切れたときだけ使えます）。",
    streak_already_restored: "今回の途切れにはすでに連続日数の回復を使っています。",
    bad_claim: "受け取る内容が正しくありません。",
    already_claimed: "この報酬はすでに受け取っています。",
    conflict: "同時に別の変更がありました。もう一度お試しください。",
};

export class InventoryError extends Error {

    constructor( public code: InventoryErrorCode, message?: string ) {
        super( message ?? INVENTORY_ERROR_MESSAGES[code] );
    }

}

/** Maps any error to a user-facing Japanese message. */
export function describeInventoryError( error: unknown ): string {

    if( error instanceof InventoryError ) return error.message;
    const msg = error instanceof Error ? error.message : String( error );
    if( msg.includes( "inventory_conflict" ) || msg.includes( "xp_conflict" ) ) return INVENTORY_ERROR_MESSAGES.conflict;
    if( msg.includes( "mailbox_already_claimed" ) ) return INVENTORY_ERROR_MESSAGES.already_claimed;
    return "アイテムの処理に失敗しました。時間をおいて再度お試しください。";

}
