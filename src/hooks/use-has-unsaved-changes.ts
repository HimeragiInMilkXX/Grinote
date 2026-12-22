"use client";

import { useAtomValue } from "jotai/react";
import { treeRequiresSaveActionAtom } from "@/atoms/tree_requires_save_action_atom";
import { memoUnsavedAtom } from "@/atoms/material_atoms";
import { projectSettingsDirtyAtom } from "@/atoms/project_settings_atoms";
import { confirmDiscard } from "@/components/miscellaneous/confirm-dialog";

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

/**
 * `onNavigate` for links that leave the page: with unsaved changes it cancels the navigation, asks in the
 * shared dialog (Figma `UnsavedChangesGuard`) and calls `proceed` only after 破棄して移動.
 * Returns whether the navigation goes on right away.
 */
export function confirmLeave( hasUnsavedChanges: boolean, e: { preventDefault(): void }, proceed: () => void ): boolean {

    if( !hasUnsavedChanges ) return true;

    e.preventDefault();
    void confirmDiscard().then( ok => { if( ok ) proceed(); } );
    return false;

}
