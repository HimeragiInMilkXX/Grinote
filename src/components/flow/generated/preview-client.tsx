"use client"

import { TaskNodeType } from "@/types/flow"
import { FLOW_ARIA_LABELS } from "../aria-labels"
import { Background, BackgroundVariant, Controls, Edge, ReactFlow, useEdgesState, useNodesState } from "@xyflow/react"
import PreviewTaskNode from "./preview-task-node";

const nodeTypes = {

    taskNode: PreviewTaskNode

}

type PreviewClientProps = {

    initialNodes: TaskNodeType[];
    initialEdges: Edge[];

}

/** Read-only preview of a graph. It is mounted fresh each time the preview opens, so initial state is enough. */
const PreviewClient = ( { initialNodes, initialEdges }: PreviewClientProps ) => {

    const [ nodes ] = useNodesState<TaskNodeType>( initialNodes );
    const [ edges ] = useEdgesState<Edge>( initialEdges );

    return (
        <div className="size-full">

            { nodes.length > 0 && (

                <ReactFlow
                    ariaLabelConfig={FLOW_ARIA_LABELS}
                    nodes={nodes}
                    edges={edges}
                    nodeTypes={nodeTypes}
                    fitView
                    fitViewOptions={{ padding: { top: "12%", right: "46%", bottom: "12%", left: "5%" } }}
                    style={{ backgroundColor: "var(--color-plum)", "--xy-edge-stroke-default": "#2c1825" } as React.CSSProperties}
                >

                    <Background variant={BackgroundVariant.Lines} gap={16} color="rgb(255 255 255 / 0.045)"/>
                    <Controls/>

                </ReactFlow>

            ) }

        </div>
    )
}

export default PreviewClient
