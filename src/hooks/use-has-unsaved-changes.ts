"use client";

import { useAtomValue } from "jotai/react";
import { treeRequiresSaveActionAtom } from "@/atoms/tree_requires_save_action_atom";
import { memoUnsavedAtom } from "@/atoms/material_atoms";
import { projectSettingsDirtyAtom } from "@/atoms/project_settings_atoms";

/**
 * Unsaved tree edits (of `projectId` only; null = not on a project page, so a stale tree flag is ignored),
 * memo edits or project settings.
 */
export function useHasUnsavedChanges( projectId: string | null ): boolean {

    const tree = useAtomValue( treeRequiresSaveActionAtom );
    const memoIds = useAtomValue( memoUnsavedAtom );
    const settings = useAtomValue( projectSettingsDirtyAtom );

    const treeDirty = projectId !== null && tree.requiresSave && tree.projectId === projectId;
    return treeDirty || memoIds.length > 0 || settings;

}

/** `onNavigate` for links that leave the page: asks before dropping unsaved changes. Returns whether it goes on. */
export function confirmLeave( hasUnsavedChanges: boolean, e: { preventDefault(): void } ): boolean {

    if( hasUnsavedChanges && !window.confirm( "保存されていない変更を破棄しますか？" ) ) {

        e.preventDefault();
        return false;

    }
    return true;

}
