"use client"

import { TaskNodeType } from "@/types/flow"
import { FLOW_ARIA_LABELS } from "../aria-labels"
import { Background, BackgroundVariant, Controls, Edge, Panel, ReactFlow, useEdgesState, useNodesState } from "@xyflow/react"
import { getLayoutedElements } from "@/app/project/[projectId]/(ready)/tree/clientActions";
import { Button } from "@/components/ui/button";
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

    const [ nodes, setNodes ] = useNodesState<TaskNodeType>( initialNodes );
    const [ edges, setEdges ] = useEdgesState<Edge>( initialEdges );

    const layoutNodes = () => {

        const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements( nodes, edges );

        setNodes( layoutedNodes );
        setEdges( layoutedEdges );

    };

    return (
        <div className="size-full">

            { nodes.length > 0 && (

                <ReactFlow ariaLabelConfig={FLOW_ARIA_LABELS} nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView style={{ backgroundColor: "var(--color-plum)", "--xy-edge-stroke-default": "#2c1825" } as React.CSSProperties}>

                    <Background variant={BackgroundVariant.Lines} gap={16} color="rgb(255 255 255 / 0.045)"/>
                    <Controls/>

                    <Panel position="top-right" className="mt-[11dvh]">

                        <Button onClick={layoutNodes}> レイアウト </Button>

                    </Panel>

                </ReactFlow>

            ) }

        </div>
    )
}

export default PreviewClient
