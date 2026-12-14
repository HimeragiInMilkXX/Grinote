type ActionProgress = {
    isAction: boolean;
    isRoot: boolean;
    isCompleted: boolean | null;
    isLoop: boolean | null;
    repetitions_required: number | null;
    repetitions_completed: number | null;
};

export function phaseReadiness(nodes: readonly ActionProgress[]) {
    const actions = nodes.filter(node => node.isAction && !node.isRoot);
    const done = actions.filter(node => node.isCompleted && (!node.isLoop ||
        (node.repetitions_required !== null && (node.repetitions_completed ?? 0) >= node.repetitions_required))).length;
    return { total: actions.length, done, ready: actions.length > 0 && actions.length === done };
}
