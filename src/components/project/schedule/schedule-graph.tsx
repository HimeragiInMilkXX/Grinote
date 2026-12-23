"use client";

import { Background, BackgroundVariant, Handle, Position, ReactFlow, ReactFlowProvider, useNodesInitialized, useNodesState, useReactFlow, type Edge, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Check, Repeat, StickyNote } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { FLOW_ARIA_LABELS } from "@/components/flow/aria-labels";
import type { TaskNodeType } from "@/types/flow";
import { cn } from "@/lib/utils";

/** What the schedule page tells the nodes: which are scheduled on the focused day, and the pick state. */
export type ScheduleGraphState = {
    /** node id → pending / done sessions on the focused day */
    marks: Record<string, { pending: number; done: number }>;
    picking: boolean;
    /** nodes that can be picked (open actions) */
    pickable: ReadonlySet<string>;
    picked: ReadonlySet<string>;
    /** label of the focused day's badge (今日 / 予定) */
    badge: string;
};

const StateContext = createContext<ScheduleGraphState>( { marks: {}, picking: false, pickable: new Set(), picked: new Set(), badge: "予定" } );

/** A read-only tree node: the colours of the tree, a violet outline + count when scheduled that day, a teal frame when picked. */
function ScheduleNode( { id, data }: NodeProps<TaskNodeType> ) {

    const { marks, picking, pickable, picked, badge } = useContext( StateContext );
    const task = data.task;
    const mark = marks[ id ];
    const selectable = picking && pickable.has( id );
    const isPicked = picking && picked.has( id );

    return (

        <div
            className={cn(
                "task-node relative w-max min-w-36 max-w-60 border-2 p-3 text-center shadow-[4px_4px_4px_0_#00000040] transition-colors",
                isPicked ? "border-teal" : mark && !picking ? "border-violet-400" : "border-[#562f4a]",
                task.isCompleted && "opacity-30",
                picking && !selectable && !task.isCompleted && "opacity-45",
                selectable && "cursor-pointer hover:border-teal/70",
            )}
            style={{ backgroundColor: task.bg_color ?? "#33152a", color: task.text_color ?? "#ffffff" }}
            aria-label={ `${task.task_name}${ mark ? `（${badge}${ mark.pending + mark.done }件）` : "" }${ isPicked ? "（選択中）" : "" }` }
        >

            { !task.isRoot && <Handle type="target" position={Position.Left} id="target" isConnectable={false}/> }
            <div className="line-clamp-3 text-[13px] leading-[18px] font-medium break-words" title={task.task_name}>{ task.task_name }</div>
            <Handle type="source" position={Position.Right} id="source" isConnectable={false}/>

            { mark && (
                <span className="pointer-events-none absolute -top-2.5 right-4 rounded-full bg-violet-500 px-2 py-px text-[10px] font-bold whitespace-nowrap text-white shadow-sm">
                    { badge }{ mark.pending + mark.done > 1 ? ` ×${ mark.pending + mark.done }` : "" }
                </span>
            ) }

            { isPicked && <Check className="pointer-events-none absolute -top-3 -left-3 size-6 rounded-full bg-teal p-1 text-white" strokeWidth={4}/> }
            { !isPicked && task.isCompleted && <Check className="action-attached-icon absolute -left-2.25 -top-2.25 stroke-green-600!" size={24} strokeWidth={4}/> }
            { task.isLoop && <Repeat className="action-attached-icon absolute -right-1.75 -top-2 stroke-black!" size={16} strokeWidth={2.5}/> }
            { ( task.isAction && !task.isLoop ) && <StickyNote className="action-attached-icon absolute -right-1.25 -top-1.5 stroke-black!" size={13} strokeWidth={2.5}/> }

        </div>

    );

}

const nodeTypes = { taskNode: ScheduleNode };

/** Fits the tree into the left part of the window (the panel takes the right) once the nodes are measured. */
function Placer( { nodes }: { nodes: TaskNodeType[] } ) {

    const { getNodes, getNodesBounds, setViewport } = useReactFlow();
    const initialized = useNodesInitialized();
    const placed = useRef( false );

    useEffect( () => {

        if( !initialized || placed.current || nodes.length === 0 ) return;

        const root = document.querySelector( ".schedule-graph" )?.getBoundingClientRect();
        if( !root ) return;

        // the store's nodes carry the measured sizes
        const bounds = getNodesBounds( getNodes() );
        if( bounds.width === 0 || bounds.height === 0 ) return;

        // left 11% (sidebar) .. 48% (panel), 9% .. 85% from the top
        const area = { x: root.width * 0.11, y: root.height * 0.09, w: root.width * 0.37, h: root.height * 0.76 };
        const zoom = Math.min( 1.2, Math.max( 0.3, Math.min( area.w / bounds.width, area.h / bounds.height ) ) );

        void setViewport( { zoom, x: area.x + ( area.w - bounds.width * zoom ) / 2 - bounds.x * zoom, y: area.y + ( area.h - bounds.height * zoom ) / 2 - bounds.y * zoom } );
        placed.current = true;

    }, [ initialized, nodes, getNodes, getNodesBounds, setViewport ] );

    return null;

}

type Props = {
    nodes: TaskNodeType[];
    edges: Edge[];
    state: ScheduleGraphState;
    onPick: ( nodeId: string ) => void;
};

/** The read-only goal tree on the left of the schedule page (Figma `Page / Project / Schedule`). */
export default function ScheduleGraph( { nodes, edges, state, onPick }: Props ) {

    // the store keeps the measured sizes (React Flow needs onNodesChange for that), the graph itself never changes
    const [ flowNodes, , onNodesChange ] = useNodesState<TaskNodeType>( useMemo( () => nodes.map( n => ( { ...n, draggable: false, selectable: false, connectable: false } ) ), [ nodes ] ) );

    return (

        <StateContext.Provider value={state}>

            <ReactFlowProvider>

                <div className="schedule-graph absolute inset-0">

                    <ReactFlow
                        ariaLabelConfig={FLOW_ARIA_LABELS}
                        nodes={flowNodes}
                        onNodesChange={onNodesChange}
                        edges={edges}
                        nodeTypes={nodeTypes}
                        nodesDraggable={false}
                        nodesConnectable={false}
                        elementsSelectable={false}
                        zoomOnDoubleClick={false}
                        onNodeClick={ ( _e, node ) => { if( state.picking && state.pickable.has( node.id ) ) onPick( node.id ); } }
                        style={{ backgroundColor: "var(--color-plum)", "--xy-edge-stroke-default": "#2c1825", "--xy-edge-stroke-width-default": 1.2 } as React.CSSProperties}
                    >
                        <Background variant={BackgroundVariant.Lines} gap={16} color="rgb(255 255 255 / 0.045)" lineWidth={1}/>
                    </ReactFlow>

                    <Placer nodes={nodes}/>

                </div>

            </ReactFlowProvider>

        </StateContext.Provider>

    );

}
