# Materials & Goal Tree

### Materials
- `materials` has `is_favourite` and `pinned_at` (null = not pinned; pins are ordered by it). The pin limit is `MATERIAL_PIN_LIMIT` in `src/lib/materials/config.ts`, enforced in `setMaterialPinned`. `getProjectMaterials` excludes pinned rows; `getPinnedMaterials` lists them above the table regardless of search/filter.
- `material_nodes(material_id, node_id, project_id)` links materials to tree nodes. Both FKs are `ON DELETE CASCADE`, so deleting a node (via `saveGraphToNodes`) or a material removes its links; no app code does this. Links are written straight to the DB (`setMaterialNodeLinks` / `setNodeMaterialLinks`), not through the tree save, and only saved nodes can be linked.
- `MaterialViewer` (`components/material/material-viewer.tsx`) renders any material with `MaterialViewerHeader` (favourite/pin/link) and a `MemoSection` (the `content` column) under every non-memo type. It's shared by the material tabs and `LinkedMaterialsList` (sheet viewer used in the node panel and on-air).
- Memo images go to `materials/{id}/memo/`; `clearUnusedImages` only cleans that folder, never the material's main file. `RichTextEditor` needs `material_id`.
- Unsaved memos: `RichTextEditor`'s `onChange` fires on user edits and inserted AI drafts (loading `content` uses `emitUpdate: false`). `useUnsavedMemo` keeps dirty material ids in `memoUnsavedAtom`; the memo editors show a notice, the tab trigger shows a red dot, and closing a tab, closing the material sheet, leaving via `project-navigation.tsx`, or reloading asks first. Material tab panels use `keepMounted` so switching tabs doesn't drop edits.
- The root node can't hold materials: pickers hide it, the link server actions and `normalizeMaterialOps` (`rootIds`) reject it, and the `material_nodes` RLS `with check` refuses root nodes.
- Bulk create: dropping files on the list sets `materialCreateQueueAtom`; `create/material-create-panel.tsx` queues them with `detectMaterialType` (`src/lib/materials/detect-type.ts`) and each item must be confirmed before 全て保存. List reloads are driven by `materialListVersionAtom`.


### Goal tree
- Client: `src/components/flow/` (`flow-client.tsx`, `task-node.tsx`). Nodes are `TaskNodeType = Node<{label, task: Task}, 'taskNode'>` (`src/types/flow.ts`). Auto-layout uses dagre (`tree/clientActions.ts`).
- Persistence: `tree/serverActions.ts` `saveGraphToNodes` turns the React Flow JSON into flat `nodes` rows (`pos_x/pos_y`, `parent_node_id` taken from edges, `time_limit` stored as a Postgres interval via `durationObjectToInterval`/`intervalToDurationObject` in `src/utils/utils.ts`), then upserts and deletes rows to match. Edges aren't stored, only `parent_node_id`.
- Node ids: `nodes.id` is a global uuid PK, so always create ids with `newNodeId(taken)` from `src/lib/tree/ids.ts` (works without `crypto.randomUUID` over plain http), never `crypto.randomUUID()` directly. JSON import gives every pasted node a fresh id. `saveGraphToNodes` sanitizes ids (`sanitizeGraphIds`), upserts only rows already in this project, plain-inserts new rows (a row of another project is remapped, never overwritten), and returns `{ idMap }` that `flow-client.tsx` applies to the canvas.
- Domain rules: exactly one `isRoot` node, and an action parent can't start until all its direct children are complete.

