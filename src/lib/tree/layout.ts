import dagre from "@dagrejs/dagre";
import { Position, type Edge } from "@xyflow/react";
import type { TaskNodeType } from "@/types/flow";

/**
 * Box of a task node, kept in step with the classes in `components/flow/task-node.tsx`
 * (and `generated/preview-task-node.tsx`): `p-3`, a 1px border, `min-w-36` / `max-w-60`,
 * a 12px label with a 1.5 line height, at most 3 lines (`line-clamp-3`).
 */
export const NODE_BOX = {
    minWidth: 144,
    maxWidth: 240,
    paddingX: 24,
    paddingY: 24,
    border: 2,
    fontSize: 12,
    lineHeight: 18,
    maxLines: 3,
} as const;

export const LAYOUT_SPACING = {
    /** Gap between siblings (vertical, in LR). Leaves room for the badges above/below a node. */
    nodesep: 28,
    /** Gap between ranks (horizontal, in LR), wide enough for readable smoothstep elbows. */
    ranksep: 110,
    edgesep: 16,
} as const;

// Full-width glyphs (CJK, kana, hangul, full-width forms) are about 1em wide;
// the rest is rounded up so the estimate errs on the large side.
const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/u;
const charWidth = ( ch: string ) => {
    if( WIDE.test( ch ) ) return NODE_BOX.fontSize;
    if( ch === " " ) return NODE_BOX.fontSize * 0.35;
    return NODE_BOX.fontSize * 0.6;
};

/** Rough size of a node that hasn't been rendered (AI drafts, previews). Measured sizes win. */
export function estimateNodeSize( label: string ): { width: number, height: number } {

    const textWidth = Array.from( label ?? "" ).reduce( ( sum, ch ) => sum + charWidth( ch ), 0 );
    const chrome = NODE_BOX.paddingX + NODE_BOX.border;
    const contentMax = NODE_BOX.maxWidth - chrome;

    const width = Math.min( NODE_BOX.maxWidth, Math.max( NODE_BOX.minWidth, Math.ceil( textWidth ) + chrome ) );
    // Word wrapping wastes a little of each line, so count 10% extra before splitting into lines
    const lines = Math.min( NODE_BOX.maxLines, Math.max( 1, Math.ceil( ( textWidth * 1.1 ) / contentMax ) ) );
    const height = lines * NODE_BOX.lineHeight + NODE_BOX.paddingY + NODE_BOX.border;

    return { width, height };

}

const nodeSize = ( node: TaskNodeType ) => {

    const { width, height } = node.measured ?? {};
    if( width && height ) return { width, height };
    return estimateNodeSize( node.data?.task?.task_name ?? node.data?.label ?? "" );

};

/** Left-to-right dagre layout. Pure: returns new node objects, leaves edges as they are. */
export const getLayoutedElements = ( nodes: TaskNodeType[], edges: Edge[] ): { nodes: TaskNodeType[], edges: Edge[] } => {

    // A fresh graph per call, so nodes removed since the last layout don't linger
    const dagreGraph = new dagre.graphlib.Graph().setDefaultEdgeLabel( () => ({}) );

    dagreGraph.setGraph( { rankdir: "LR", ...LAYOUT_SPACING } );

    const sizes = new Map( nodes.map( node => [ node.id, nodeSize( node ) ] ) );

    sizes.forEach( ( size, id ) => dagreGraph.setNode( id, size ) );

    // An edge to a missing node would make dagre add a sizeless node
    edges.forEach( edge => {
        if( sizes.has( edge.source ) && sizes.has( edge.target ) ) dagreGraph.setEdge( edge.source, edge.target );
    } );

    dagre.layout( dagreGraph );

    const newNodes = nodes.map( node => {

        const { x, y } = dagreGraph.node( node.id );
        const { width, height } = sizes.get( node.id )!;

        return {
            ...node,
            targetPosition: Position.Left,
            sourcePosition: Position.Right,
            position: { x: x - width / 2, y: y - height / 2 },
        };

    } );

    return { nodes: newNodes, edges };

};
