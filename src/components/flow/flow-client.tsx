"use client"

import { useEffect, useRef, useState } from "react";
import { FLOW_ARIA_LABELS } from "./aria-labels";
import { ReactFlow, addEdge, Node, Edge, Connection, OnConnect, applyNodeChanges, applyEdgeChanges, Background, BackgroundVariant, useReactFlow, ConnectionLineType, getOutgoers, EdgeMouseHandler, Panel, OnConnectStartParams, NodeMouseHandler, ReactFlowJsonObject, ReactFlowInstance, useNodesInitialized, NodeChange, EdgeChange, OnConnectEnd, IsValidConnection } from "@xyflow/react";
import useUndoable from "use-undoable";

import '@xyflow/react/dist/style.css';
import TaskNode from "@/components/flow/task-node";
import { TaskNodeType } from "@/types/flow";
import FlowContextMenu from "@/components/flow/flow-context-menu";
import NodeContextMenu from "@/components/flow/node-context-menu";
import NodeDataDisplayEditor from "@/components/flow/node-data-display-editor";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Plus, Redo2, Save, SquarePen, Trash2, Undo2, X, Zap } from "lucide-react";
import NodeDataConfirmPanel from "@/components/flow/node-data-confirm-panel";
import { getLayoutedElements } from "@/app/project/[projectId]/(ready)/tree/clientActions";
import { toast } from "sonner";
import FlowProcessLoading from "@/components/flow/flow-process-loading";
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import { treeRequiresSaveActionAtom } from "@/atoms/tree_requires_save_action_atom";
import { isLoadingAtom } from "../miscellaneous/loading-overlay";
import { useTutorialStep } from "@/hooks/useTutorialStep";
import { graphEditRequestAtom } from "@/atoms/graph_edit_request_atom";
import RequestedUpdateConfirmationPanel from "./generated/requested-update-confirmation-dialog";
import { applyTreeChanges, rekeyAddOps, type TreeChangeOps } from "@/lib/tree/tree-changes";
import { applyIdMap, newNodeId, remapNodeIds, type IdMap } from "@/lib/tree/ids";
import type { GraphEditRequest } from "@/atoms/graph_edit_request_atom";
import { nextActionHighlightAtom } from "@/atoms/next_action_atom";
import NextActionDialog from "@/components/next-action/next-action-dialog";
import { afterTreeSave } from "@/lib/next-action/actions";
import { NEXT_ACTION_ENABLED } from "@/lib/next-action/config";
import { planHighlights } from "@/lib/next-action/resolve";
import type { PlanItemRole } from "@/lib/next-action/types";
import { scheduleTodayHighlightAtom, scheduleVersionAtom } from "@/atoms/schedule_atoms";
import { getScheduleView } from "@/lib/schedule/actions";
import { todayHighlights } from "@/lib/schedule/days";
import type { ScheduleHighlight } from "@/lib/schedule/types";
import { ActiveEffectsBadges } from "@/components/inventory/active-effects-badges";
import TrapeziumPanel from "@/components/layout/trapezium-panel";
import HideProjectNav from "@/components/navigation/hide-project-nav";
import { appMenuHiddenAtom } from "@/components/navigation/app-menu";
import { confirmDialog } from "@/components/miscellaneous/confirm-dialog";
import { NodeMaterialsDialog } from "@/components/flow/node-materials-picker";
import { assistantDrawerOpenAtom } from "@/components/assistant/assistant-drawer";
import { getNodeDeleteImpact } from "@/app/project/[projectId]/(ready)/tree/serverActions";
import { cn } from "@/lib/utils";

// Where the tree may sit, as fractions of the canvas: the trapezium takes ~44% of the right side while a task is open and ~28%
// while it is parked (1/3 outside the window); the sidebar takes the left side except in select mode.
const fitRect = ( panelOpen: boolean, navVisible: boolean ) => ( { left: navVisible ? 0.11 : 0.05, right: panelOpen ? 0.55 : 0.71, top: 0.09, bottom: 0.85 } );

const nodeTypes = {
    taskNode: TaskNode
}

type Elements = { nodes: TaskNodeType[], edges: Edge[] }

type ClientPoint = { clientX: number, clientY: number }

interface FlowClientProps {

    hasActiveTask: boolean;
    readOnly?: boolean;
    /** a 単発タスク (no node) runs / waits for its report: the tree stays editable, but no node can start */
    spontaneousOpen?: "running" | "report" | null;
    /** 単発タスク may start now (today's plan is done, nothing is open) */
    canStartSpontaneous?: boolean;
    initialNodes: TaskNodeType[];
    initialEdges: Edge[];
    project_id: string;
    phaseId: string;
    saveGraphToNodes: ( rawData: ReactFlowJsonObject<TaskNodeType, Edge>, project_id: string, phaseId: string ) => Promise<{ idMap: IdMap }>;
    isInitialEditMode?: boolean
    /** nodes of the saved next action (highlighted) */
    /** node of the running task (or the pending report) */
    activeNodeId?: string | null
    nextActionHighlights?: Record<string, PlanItemRole>
    /** nodes with pending schedule entries today (highlighted) */
    scheduleHighlights?: Record<string, ScheduleHighlight>
    /** page title (read by screen readers) and the phase / read-only notice under the heading */
    title: string
    notice?: string | null
    /** record id of a finished task whose report is still pending */
    pendingReportId?: number | null

}

export const hasActiveTaskAtom = atom(false);

/** node id of the running task (or the one whose report is pending), for the tree tooltip */
export const activeTaskNodeIdAtom = atom<string | null>(null);

/**
 * Accepted AI drafts were built against the saved tree; give their new nodes fresh ids if any
 * collide with the current canvas. Cached per request so the preview and the confirmed result
 * use the same ids.
 */
const rekeyedOpsCache = new WeakMap<GraphEditRequest, TreeChangeOps>();

const opsForCanvas = ( request: GraphEditRequest, canvasIds: Set<string> ): TreeChangeOps => {
    const cached = rekeyedOpsCache.get( request );
    if( cached && !cached.add.some( a => canvasIds.has( a.key ) ) ) return cached;
    const ops = rekeyAddOps( request.ops, canvasIds );
    rekeyedOpsCache.set( request, ops );
    return ops;
}

const createTaskNode = ( position: { x: number, y: number }, isLoop: boolean, isAction: boolean, takenIds: Set<string> ): TaskNodeType => {

    const name = isAction ? ( isLoop ? '繰り返し行動' : '行動' ) : "レーベル";

    return {

        id: newNodeId( takenIds ),
        position,
        data: { label: name, task: {

            task_name: name,
            bg_color: "#33152A",
            text_color: "#FFFFFF",
            description: "",
            time_limit: { hours: 0, minutes: 2, seconds: 0 },
            isLoop: isLoop,
            repetitions_required: 2,
            isCompleted: false,
            isAction: isAction,
            repetitions_completed: 0,
            isRoot: false

            }
        },
        type: 'taskNode',

    }

}

/** Boxed message at the bottom of the canvas (Figma `行動中は閲覧のみです`). */
const BottomNotice = ( { tone = "default", children }: { tone?: "default" | "danger"; children: React.ReactNode } ) => (
    <div className={cn( "pointer-events-auto flex flex-col items-center gap-2 bg-[#33152a]/80 px-6 py-3 text-center shadow-[4px_4px_4px_#00000040]", tone === "danger" ? "text-[clamp(1rem,1.25vw,1.5rem)] text-destructive" : "text-[clamp(.9rem,1vw,1.2rem)] text-white" )}>
        {children}
    </div>
);

function FlowClient( { hasActiveTask, readOnly = false, spontaneousOpen = null, canStartSpontaneous = false, activeNodeId = null, initialNodes, initialEdges, saveGraphToNodes, project_id, phaseId, isInitialEditMode = true, nextActionHighlights, scheduleHighlights, title, notice = null, pendingReportId = null }: FlowClientProps ) {

    // For onboarding
    const advanceTutorial = useTutorialStep( project_id );

    const nodesInitialized = useNodesInitialized();

    // Toggle edit/pick mode
    const [ isEditMode, setIsEditMode ] = useState(isInitialEditMode);

    useEffect( () => setIsEditMode(isInitialEditMode), [isInitialEditMode])

    // Determine whether nodes are interactable
    const setHasActiveTaskAtom = useSetAtom(hasActiveTaskAtom)
    useEffect( () => setHasActiveTaskAtom( hasActiveTask ), [hasActiveTask, setHasActiveTaskAtom]);
    const setActiveTaskNodeId = useSetAtom(activeTaskNodeIdAtom)
    useEffect( () => {
        setActiveTaskNodeId( activeNodeId );
        return () => setActiveTaskNodeId( null );
    }, [activeNodeId, setActiveTaskNodeId]);

    // Next action: highlighted nodes + the "plan the next task?" popup after a save
    const setNextActionHighlights = useSetAtom( nextActionHighlightAtom );
    useEffect( () => {
        setNextActionHighlights( nextActionHighlights ?? {} );
        return () => setNextActionHighlights( {} );
    }, [ nextActionHighlights, setNextActionHighlights ] );
    const [ nextActionOpen, setNextActionOpen ] = useState( false );

    // Today's schedule: highlighted nodes, reloaded after a save or when the assistant changes the schedule
    const setScheduleHighlights = useSetAtom( scheduleTodayHighlightAtom );
    useEffect( () => {
        setScheduleHighlights( scheduleHighlights ?? {} );
        return () => setScheduleHighlights( {} );
    }, [ scheduleHighlights, setScheduleHighlights ] );
    const reloadScheduleHighlights = () => {
        getScheduleView( project_id ).then( res => {
            if( res.ok ) setScheduleHighlights( todayHighlights( res.view.entries, res.view.todayKey ) );
        } );
    };
    const scheduleVersion = useAtomValue( scheduleVersionAtom );
    const firstScheduleVersion = useRef( scheduleVersion );
    useEffect( () => {
        if( !readOnly && scheduleVersion !== firstScheduleVersion.current ) reloadScheduleHighlights();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ scheduleVersion ] );

    const canEdit = !readOnly && !hasActiveTask && isEditMode;

    // Figma `Tree / SelectTask`: picking a task hides the sidebar and the menu button
    const pickMode = !isEditMode && !readOnly && !hasActiveTask;
    const setAppMenuHidden = useSetAtom( appMenuHiddenAtom );
    useEffect( () => {
        setAppMenuHidden( pickMode );
        return () => setAppMenuHidden( false );
    }, [ pickMode, setAppMenuHidden ] );

    // the assistant (AIにツリーを提案してもらう)
    const setAssistantOpen = useSetAtom( assistantDrawerOpenAtom );

    // Helper functions for the graph
    const { screenToFlowPosition, fitView, getNodesBounds, setViewport } = useReactFlow();


    // Ref of the ReactFlow Div Element
    const reactFlowRef = useRef<HTMLDivElement | null>(null);

    // Re-focus to the ReactFlow Div Element
    const refocusToClient = () => reactFlowRef.current?.focus();


    // elements.nodes and elements.edges are the only truth source of what's on the graph
    const [elements, setElements, { undo, canUndo, redo, canRedo }] = useUndoable<Elements>(
        { nodes: initialNodes, edges: initialEdges },
        { behavior: "destroyFuture" },
    );

    // Force Save: Route
    const [ requiresSaveAction, setRequiresSaveAction ] = useState<boolean>(false);
    const setSaveCheckAtom = useSetAtom( treeRequiresSaveActionAtom );

    useEffect( () => {

        setSaveCheckAtom({

            projectId: project_id,
            requiresSave: requiresSaveAction

        })

    }, [ requiresSaveAction, project_id, setSaveCheckAtom ])

    useEffect( () => () => setSaveCheckAtom({ projectId: null, requiresSave: false } ), [setSaveCheckAtom])

    // Force Save: Page
    useEffect(() => {

        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (!requiresSaveAction) return;
            e.preventDefault();
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);

    }, [requiresSaveAction]);


    // Context Menu related
    const [ showMenu, setShowMenu ] = useState<boolean>(false)
    const [ showNodeMenu, setShowNodeMenu ] = useState<boolean>(false);
    const [ menuPosition, setMenuPosition ] = useState<{ x: number, y: number }>();
    const [ showEditor, setShowEditor ] = useState<boolean>( false )
    // タスクを編集 (menu) opens the panel straight in edit mode; a click only shows the details
    const [ editIntent, setEditIntent ] = useState<boolean>( false )
    const [ materialsDialogOpen, setMaterialsDialogOpen ] = useState<boolean>( false )

    // Close All Menus
    const closeAllMenus = () => {
        setShowMenu(false);
        setShowNodeMenu(false);
        setShowEditor(false);
    }

    // Extra actions on redo/undo
    const handleReverseAction = () => {

        closeAllMenus();
        setRequiresSaveAction(true)
        refocusToClient()

    }

    // Replace nodes or edges; `ignore` skips recording the change in undo/redo history
    const triggerUpdate = <K extends keyof Elements>( key: K, value: Elements[K], ignore = false ) => {
        setElements(
            (e) => ({ ...e, [key]: value }),
            "destroyFuture",
            ignore,
        );
    };

    // Update Node properties (not recorded in history)
    const updateNode = ( node_id: string, options: Partial<TaskNodeType> ) => {

        setElements( current => ({

            ...current,
            nodes: current.nodes.map( node => node_id === node.id ? { ...node, ...options } : node )

        }), "destroyFuture", true )

    }


    // Triggered on edge connect attempt
    const onConnect: OnConnect = (connection) => {

        if( !canEdit ) return;

        const newEdge = { ...connection, type: ConnectionLineType.SmoothStep, animated: false };

        setElements((current) => ({
            ...current,
            edges: addEdge( newEdge, current.edges )
        }));

        setRequiresSaveAction(true)

    };

    // Validate the attempted edge connect(can't feed to itself/create a loop)
    const isValidConnection: IsValidConnection = (connection: Edge | Connection) => {

        // Get the connected target
        const target = elements.nodes.find((node) => node.id === connection.target);

        if( !target ) return false;

        // Reject if it's trying to connect to itself
        if (target.id === connection.source) return false;

        // Get the connection source
        const source = elements.nodes.find( node => node.id === connection.source );

        // A completed task can't initialise a connection
        if( source?.data.task.isCompleted ) return false;

        // Reject if the connected target is already connected by something else
        const targetAlreadyHasParent = elements.edges.some((edge) => edge.target === connection.target);
        if ( targetAlreadyHasParent ) return false;

        // Reject if the connection results a loop
        const hasCycle = (node: Node, visited = new Set<string>()): boolean => {

            if (visited.has(node.id)) return false;

            visited.add(node.id);

            for (const outgoer of getOutgoers(node, elements.nodes, elements.edges)) {
                if (outgoer.id === connection.source) return true;
                if (hasCycle(outgoer, visited)) return true;
            }

            return false;

        };

        return !hasCycle(target);
    };

    // Remove Edge on right-clicking
    const onEdgeContextMenu: EdgeMouseHandler = (e, edge) => {

        e.preventDefault();
        e.stopPropagation();

        if( !canEdit ) return;

        setElements((current) => ({
            ...current,
            edges: current.edges.filter((item) => item.id !== edge.id),
        }), "destroyFuture", false);

        refocusToClient()

        setRequiresSaveAction(true)

    }


    // State of nodes that is currently selected
    const [ selectedNode, setSelectedNode ] = useState<TaskNodeType | null>(null);

    // Drag from handle
    const [ connectingNodeInfo, setConnectingNodeInfo ] = useState<{ node_id: string, handle_id: string } | null>(null);

    const onConnectStart = ( _e: unknown, params: OnConnectStartParams ) => {

        if( !canEdit ) return;

        if( params.handleType === "source" && params.nodeId && params.handleId ) {

            setConnectingNodeInfo({

                node_id: params.nodeId,
                handle_id: params.handleId

            })

        }

    }

    const onConnectEnd: OnConnectEnd = ( e ) => {

        const target = e.target as HTMLElement | null;
        const targetIsPane = target?.classList.contains('react-flow__pane')

        if( targetIsPane && connectingNodeInfo && "clientX" in e ) {

            setMenuPosition({ x: e.clientX, y: e.clientY })
            setShowMenu(true)

        } else {

            setConnectingNodeInfo(null)

        }

    }

    const openMenuAt = ( e: ClientPoint, menu: "pane" | "node" ) => {

        setShowMenu( menu === "pane" )
        setShowNodeMenu( menu === "node" )
        setConnectingNodeInfo(null)

        setMenuPosition({ x: e.clientX ?? 0, y: e.clientY ?? 0 });

    }

    // Triggered on right-clicking blank spaces
    const onContextMenu = ( e: React.MouseEvent ) => {

        e.preventDefault();
        e.stopPropagation();

        if( !canEdit ) return;

        openMenuAt( e, "pane" );

    }

    // Completed and root tasks can't be selected
    const deselectIfLocked = ( node: TaskNodeType ) => {

        if( !node.data.task.isCompleted && !node.data.task.isRoot ) return false;

        setSelectedNode( null );
        updateNode( node.id, { selected: false } );
        return true;

    }

    // Triggered on right-clicking nodes
    const onNodeContextMenu: NodeMouseHandler<TaskNodeType> = ( e, node ) => {

        e.preventDefault();
        e.stopPropagation();

        if( !canEdit ) return;

        if( deselectIfLocked( node ) ) return;

        if( selectedNode ) updateNode( selectedNode.id, { selected: false } );

        setSelectedNode( node );

        updateNode( node.id, { selected: true } );

        openMenuAt( e, "node" );

    }

    // Triggered on left-clicking blank spaces
    const onPaneClick = ( e: React.MouseEvent ) => {

        e.preventDefault();
        e.stopPropagation();

        closeAllMenus()

        if( !canEdit ) return;

        setSelectedNode(null)
        setConnectingNodeInfo(null)

    }


    // React to focus node change
    const onNodeClick: NodeMouseHandler<TaskNodeType> = ( e, node ) => {

        e.stopPropagation();

        if( hasActiveTask ) return;

        setShowMenu(false);
        setShowNodeMenu(false);

        if( deselectIfLocked( node ) ) return;

        setSelectedNode( node )

        setEditIntent( false )
        setShowEditor( true )

    }


    // React to changes, for example to exclude some changes from undo/redo history
    const onNodesChange = ( changes: NodeChange<TaskNodeType>[] ) => {

        if( changes.length === 0 || (readOnly && changes.some(change => change.type !== "dimensions" && change.type !== "select")) ) return;
        const first = changes[0];
        let ignore = first.type === "dimensions" || first.type === "position";

        if ( first.type === "position" && !first.dragging ) {
            setRequiresSaveAction(true)
            ignore = false;
        }

        triggerUpdate("nodes", applyNodeChanges(changes, elements.nodes), ignore);

    };

    const onEdgesChange = ( changes: EdgeChange<Edge>[] ) => {

        const ignore = changes[0].type === "select";
        triggerUpdate("edges", applyEdgeChanges(changes, elements.edges), ignore);
        setRequiresSaveAction(true)

    };


    // Keyboard shortcut for undo/redo (Ctrl/Cmd + Z / Y)
    const handleKeyPress = ( event: React.KeyboardEvent ) => {

        if( !canEdit ) return;
        if( !( event.ctrlKey || event.metaKey ) ) return;

        const key = event.key.toLowerCase();

        if ( canUndo && key === "z" ) {
            undo();
            handleReverseAction()
        }
        else if ( canRedo && key === "y" ) {
            redo();
            handleReverseAction()
        }

    };


    // Menu Options
    const insertNewTask = ( e: React.MouseEvent, isLoop: boolean = false, isAction: boolean = false ) => {

        if( hasActiveTask ) return;

        // Unfocus previous task
        if( selectedNode ) updateNode( selectedNode.id, { selected: false } );

        const newNode = createTaskNode( screenToFlowPosition({ x: e.clientX, y: e.clientY }), isLoop, isAction, new Set( elements.nodes.map( n => n.id ) ) );

        // Add new node and set focus
        setElements((current) => ({
            ...current,
            nodes: [ ...current.nodes, newNode ]
        }), "destroyFuture", false);

        // Connect nodes if dragged from edge
        if( connectingNodeInfo ) {

            const newEdge: Edge = {

                id: `e_${connectingNodeInfo.node_id}-${newNode.id}`,
                source: connectingNodeInfo.node_id,
                sourceHandle: connectingNodeInfo.handle_id,
                target: newNode.id,
                type: "smoothstep",
                animated: false

            }

            setElements( ( current ) => ({

                ...current,
                edges: addEdge( newEdge, current.edges )

            }))

            setConnectingNodeInfo(null);

        }

        onPaneClick(e);

        setRequiresSaveAction(true)

        advanceTutorial( 0 );

        refocusToClient()

    };

    /** The toolbar's ＋: a new action task in the middle of the visible canvas. */
    const addTaskAtCenter = () => {

        if( !canEdit ) return;

        const rect = reactFlowRef.current?.getBoundingClientRect();
        const point = { clientX: ( rect?.left ?? 0 ) + ( rect?.width ?? window.innerWidth ) * 0.45, clientY: ( rect?.top ?? 0 ) + ( rect?.height ?? window.innerHeight ) * 0.5 };

        insertNewTask( { ...point, preventDefault() {}, stopPropagation() {} } as unknown as React.MouseEvent, false, true );

    }

    const toggleMode = () => {

        if( readOnly || hasActiveTask ) return;
        setIsEditMode( mode => !mode );

    }

    const askAssistantForTree = () => {

        // the chat input can't be prefilled, so the drawer just opens: the user asks for the tree there
        closeAllMenus();
        setAssistantOpen( true );

    }

    const layoutNodes = () => {

        setElements( current => getLayoutedElements( current.nodes, current.edges ) )

        setRequiresSaveAction(true)

        closeAllMenus();

    };


    // SAVE
    const [ rfInstance, setRfInstance ] = useState<ReactFlowInstance<TaskNodeType, Edge>>();

    const [ isSaving, setIsSaving ] = useState(false);

    const setIsLoading = useSetAtom( isLoadingAtom );

    const saveGraph = async () => {

        if( !canEdit || isSaving || !rfInstance ) return;

        try {

            setIsSaving(true)
            setIsLoading(true)

            const hadChanges = requiresSaveAction;

            const { idMap } = await saveGraphToNodes( rfInstance.toObject(), project_id, phaseId );

            // The server gave some nodes new ids (an id was invalid or already used elsewhere): follow them
            if( Object.keys( idMap ).length > 0 ) {
                setElements( current => applyIdMap( current, idMap ), "destroyFuture", true );
                setSelectedNode( null );
            }

            toast.success("変更は保存されました！", { position: "top-left" });

            closeAllMenus();
            setRequiresSaveAction(false)

            await advanceTutorial( 1 );

            // ask for a next action only when the plan is missing or the edit invalidated it
            if( NEXT_ACTION_ENABLED ) afterTreeSave( project_id ).then( ( { ask, highlights } ) => {
                setNextActionHighlights( highlights );
                if( ask && hadChanges ) setNextActionOpen( true );
            } );
            // deleting a node also deletes its schedule entries
            if( hadChanges ) reloadScheduleHighlights();

        } catch {

            toast.error("保存に失敗しました。もう一度お試しください。", { position: "top-left" });

        } finally {

            setIsSaving( false );
            setIsLoading(false)
            refocusToClient()

        }

    }


    const insertByInput = ( nodes: string | TaskNodeType[], edges: string | Edge[] ) => {

        if( hasActiveTask ) return;

        if( selectedNode ) updateNode( selectedNode.id, { selected: false } );

        let parsedNodes: TaskNodeType[];
        let parsedEdges: Edge[];

        try {
            parsedNodes = typeof nodes === "string" ? JSON.parse(nodes) : nodes;
            parsedEdges = typeof edges === "string" ? ( edges.trim() ? JSON.parse( edges ) : [] ) : edges;
            if( !Array.isArray( parsedNodes ) || !Array.isArray( parsedEdges ) ) throw new Error();
        } catch {
            toast.error("JSONデータを読み取れませんでした。", { position: "top-left" });
            return;
        }

        // Imported data is a copy: every imported node gets a fresh id, so pasting twice or pasting
        // nodes from another project never reuses an id that already exists.
        const currentIds = new Set( elements.nodes.map( n => n.id ) );
        const importedIds = parsedNodes.filter( n => n && typeof n.id === "string" ).map( n => n.id );
        const { graph: imported, idMap } = remapNodeIds( { nodes: parsedNodes.filter( n => n && typeof n.id === "string" ), edges: [] }, importedIds, currentIds );

        // Keep imported edges whose ends exist (imported or already on the canvas), one parent per node
        const hasParent = new Set( elements.edges.map( e => e.target ) );
        const newEdges: Edge[] = [];
        parsedEdges.forEach( e => {
            const source = idMap[e?.source] ?? e?.source;
            const target = idMap[e?.target] ?? e?.target;
            const known = ( id: string ) => currentIds.has( id ) || imported.nodes.some( n => n.id === id );
            if( !source || !target || source === target || !known( source ) || !known( target ) || hasParent.has( target ) ) return;
            hasParent.add( target );
            newEdges.push({ ...e, id: `${source}-${target}`, source, target });
        });

        closeAllMenus()
        setSelectedNode(null)

        setElements( current => ({

            nodes: [ ...current.nodes, ...imported.nodes ],
            edges: [ ...newEdges, ...current.edges ]

        }), "destroyFuture")

        layoutNodes();

        advanceTutorial( 0 );

    }

    // Node Menu Options
    const startViewing = () => {

        setEditIntent( true );
        setShowEditor(true);
        setShowNodeMenu( false );

    }

    /** Deleting asks first when the node is already saved (its links and evidence files go with it once the tree is saved). */
    const deleteNode = async () => {

        if( hasActiveTask || !selectedNode ) return;

        const node = selectedNode;
        let impact: Awaited<ReturnType<typeof getNodeDeleteImpact>> | null = null;
        setShowMenu( false );
        setShowNodeMenu( false );

        try { impact = await getNodeDeleteImpact( project_id, node.id ); } catch { /* ask without numbers */ }

        // a node that was never saved just disappears
        if( !impact || impact.saved ) {

            const ok = await confirmDialog( {
                title: `「${node.data.task.task_name}」を削除しますか？`,
                description: impact
                    ? `このタスクノードを削除します。保存すると、紐づけられたマテリアルリンク（${impact.materialLinks}件）と、過去の証拠ファイル（${impact.evidenceFiles}件）も削除されます。保存後は元に戻せません。`
                    : "このタスクノードを削除します。保存すると、紐づけられたマテリアルリンクと過去の証拠ファイルも削除されます。保存後は元に戻せません。",
                confirmLabel: "削除する",
                cancelLabel: "キャンセル",
                destructive: true,
            } );

            if( !ok ) return;

        }

        removeSelectedNode( node );

    }

    const removeSelectedNode = ( selectedNode: TaskNodeType ) => {

        setElements( current => ({

            ...current,
            nodes: current.nodes.filter( node => node.id !== selectedNode.id),
            edges: current.edges.filter( edge => ( edge.source !== selectedNode.id ) && ( edge.target !== selectedNode.id ) )

        }), "destroyFuture", false)

        setSelectedNode( null );
        closeAllMenus();

        setRequiresSaveAction( true );

        refocusToClient()

    }

    const duplicateNode = ( e: React.MouseEvent ) => {

        if( hasActiveTask || !selectedNode ) return;

        updateNode( selectedNode.id, { selected: false } );

        const newNode: TaskNodeType = {

            id: newNodeId( new Set( elements.nodes.map( n => n.id ) ) ),
            selected: true,
            position: screenToFlowPosition( { x: e.clientX, y: e.clientY } ),
            data: selectedNode.data,
            type: 'taskNode',

        }

        onPaneClick(e);

        setElements( current => ({

            ...current,
            nodes: [ ...current.nodes, newNode ]

        }))

        setSelectedNode( newNode );

        setShowEditor( true );

        setRequiresSaveAction( true );

    }


    // Trigger on switch mode
    useEffect( () => {

        // Reject switching if not yet saved
        if( !isEditMode && requiresSaveAction ) {
            toast.error("編集内容をまず保存してください", { position: "top-left" })
            setIsEditMode( true );
        }

        closeAllMenus();
        refocusToClient();

    // Only react to the mode switch itself
    }, [isEditMode])


    // Pending ai generated changes
    const [ graphEditRequest, setGraphEditRequest ] = useAtom(graphEditRequestAtom);

    // Re-apply the accepted proposal to the CURRENT canvas, which may be newer than the draft
    const editRequestForProject = !readOnly && graphEditRequest?.project_id === project_id && graphEditRequest.phaseId === phaseId ? graphEditRequest : null;

    const getEditResult = () => editRequestForProject
        ? applyTreeChanges(
            elements,
            opsForCanvas( editRequestForProject, new Set( elements.nodes.map( n => n.id ) ) ),
            { allowedProtectedIds: editRequestForProject.allowedProtectedIds },
        )
        : null;

    const confirmEditRequest = () => {

        const result = getEditResult();

        if( !result || result.errors.length > 0 ) return;

        if( selectedNode ) updateNode( selectedNode.id, { selected: false } );
        closeAllMenus();
        setSelectedNode( null );

        // One undoable step: apply the changes and lay out the merged tree
        setElements( () => getLayoutedElements( result.graph.nodes, result.graph.edges ), "destroyFuture", false );
        void fitView({ padding: 0.16, duration: 180 });
        setGraphEditRequest( null );

        // Accepted proposals are only persisted once the tree is saved
        setRequiresSaveAction( true );

        advanceTutorial( 0 );

        refocusToClient();

    }

    // the panel (trapezium) is always there: parked 1/3 outside the window until a task is picked
    const panelOpen = !hasActiveTask && showEditor && !!selectedNode;
    const [ shownNode, setShownNode ] = useState<TaskNodeType | null>( null );
    useEffect( () => { if( panelOpen ) setShownNode( selectedNode ); }, [ panelOpen, selectedNode ] );

    // keep the whole tree visible beside the open panel (and use the free width again once it is parked)
    const placedOnce = useRef( false );
    useEffect( () => {

        const el = reactFlowRef.current;
        if( !nodesInitialized || !el || elements.nodes.length === 0 ) return;

        const { width, height } = el.getBoundingClientRect();
        const rect = fitRect( panelOpen, !pickMode );
        const area = { x: rect.left * width, y: rect.top * height, w: ( rect.right - rect.left ) * width, h: ( rect.bottom - rect.top ) * height };
        const bounds = getNodesBounds( elements.nodes );
        if( bounds.width === 0 || bounds.height === 0 ) return;

        const zoom = Math.min( 1.2, Math.max( 0.3, Math.min( area.w / bounds.width, area.h / bounds.height ) ) );
        void setViewport(
            { zoom, x: area.x + ( area.w - bounds.width * zoom ) / 2 - bounds.x * zoom, y: area.y + ( area.h - bounds.height * zoom ) / 2 - bounds.y * zoom },
            { duration: placedOnce.current ? 350 : 0 },
        );
        placedOnce.current = true;

    // only when the panel opens / closes or the nodes were measured: the user's own panning and zooming are left alone
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ panelOpen, pickMode, nodesInitialized ] );

    const modeHeading = isEditMode ? "目標を細分化しよう！" : "タスクを選びましょう！";
    const cannotToggle = readOnly || hasActiveTask;

    return (
        <div className='relative h-dvh w-full overflow-hidden bg-plum'>

            <h1 className="sr-only">{title}</h1>

            <HideProjectNav hidden={pickMode}/>

            { (!nodesInitialized && elements.nodes.length !== 0) && <FlowProcessLoading/> }

            <ReactFlow

                ariaLabelConfig={FLOW_ARIA_LABELS}
                onInit={setRfInstance}
                ref={reactFlowRef}
                nodeTypes={nodeTypes}
                style={{ backgroundColor: "var(--color-plum)", "--xy-edge-stroke-default": "#2c1825", "--xy-edge-stroke-width-default": 1.2 } as React.CSSProperties}

                nodes={elements.nodes}
                edges={elements.edges}

                onNodesChange={onNodesChange}
                onEdgesChange={readOnly ? undefined : onEdgesChange}
                deleteKeyCode={readOnly ? null : undefined}

                onNodeClick={onNodeClick}

                isValidConnection={isValidConnection}
                onConnect={onConnect}

                onEdgeContextMenu={onEdgeContextMenu}
                onNodeContextMenu={onNodeContextMenu}
                onContextMenu={onContextMenu}

                onPaneClick={onPaneClick}

                onKeyDown={handleKeyPress}

                onConnectStart={onConnectStart}
                onConnectEnd={onConnectEnd}

                nodesConnectable={canEdit}
                nodesDraggable={canEdit}

                tabIndex={0}
                fitView

            >

                <Background variant={BackgroundVariant.Lines} gap={16} color="rgb(255 255 255 / 0.045)" lineWidth={1} />

                {/* Menu */}
                { (menuPosition && isEditMode) &&  <>

                    { showMenu && <FlowContextMenu x={menuPosition.x} y={menuPosition.y} insertNewTask={insertNewTask} layoutNodes={layoutNodes} saveGraph={saveGraph} insertByInput={insertByInput} askAssistant={askAssistantForTree}/> }
                    { showNodeMenu && <NodeContextMenu x={menuPosition.x} y={menuPosition.y} startViewing={startViewing} deleteNode={deleteNode} duplicateNode={duplicateNode}
                        linkMaterials={() => { setShowNodeMenu( false ); setMaterialsDialogOpen( true ); }} canLinkMaterials={ !!selectedNode && !selectedNode.data.task.isRoot }/> }

                </>}

                {/* the active enhancement effects (display only) */}
                <Panel position="bottom-right" className="mb-[8.5dvh] max-w-[40%]">
                    {!readOnly && <ActiveEffectsBadges projectId={project_id}/>}
                </Panel>

            </ReactFlow>

            {/* the right panel (trapezium): the details of the picked task */}
            { !hasActiveTask && (
                <TrapeziumPanel shape="narrow" parked={!panelOpen} contentClassName="min-h-0">
                    <div className="h-full" aria-hidden={!panelOpen} inert={!panelOpen}>
                        { shownNode && ( isEditMode
                            ? <NodeDataDisplayEditor project_id={project_id} selectedNode={shownNode} requiresSaveAction={() => setRequiresSaveAction(true)} startEditing={editIntent} onDelete={deleteNode}/>
                            : <NodeDataConfirmPanel project_id={project_id} selectedNode={shownNode} spontaneousOpen={spontaneousOpen} readOnly={readOnly}/> ) }
                    </div>
                </TrapeziumPanel>
            ) }

            {/* top: the heading is the mode toggle */}
            <div className="pointer-events-none absolute top-[5.2%] left-[34%] z-10 flex -translate-x-1/2 flex-col items-center gap-2">

                { !cannotToggle && (
                    <button type="button" onClick={toggleMode} aria-label={`${modeHeading}（クリックで${isEditMode ? "タスク選択" : "編集"}に切り替え）`}
                        className="pointer-events-auto cursor-pointer text-center text-[clamp(1.1rem,1.25vw,1.5rem)] font-medium whitespace-nowrap text-white outline-none hover:text-white/80 focus-visible:ring-3 focus-visible:ring-ring/50">
                        {modeHeading}
                    </button>
                ) }

                { notice && <p className="pointer-events-auto bg-[#33152a]/70 px-3 py-1 text-xs text-white">{notice}</p> }

                { pickMode && ( canStartSpontaneous || spontaneousOpen ) && (
                    <div className="pointer-events-auto flex gap-2">
                        { canStartSpontaneous && (
                            <Button variant="secondary" size="sm" className="rounded-none" nativeButton={false} render={ <Link href={`/project/${project_id}/spontaneous`}/> }>
                                <Zap/> 単発タスクを始める
                            </Button>
                        ) }
                        { spontaneousOpen && (
                            <Button variant="secondary" size="sm" className="rounded-none" nativeButton={false} render={ <Link href={ spontaneousOpen === "running" ? `/project/${project_id}/onair` : `/project/${project_id}/task_report` }/> }>
                                <Zap/> { spontaneousOpen === "running" ? "単発タスク実行中" : "単発タスクのレポート待ち" }
                            </Button>
                        ) }
                    </div>
                ) }

            </div>

            {/* pending report: the tree is locked until it is submitted */}
            { pendingReportId !== null && (
                <div role="status" className="absolute top-[4%] left-[13%] z-10 flex max-w-[34vw] items-center gap-3 rounded-lg border border-highlight/70 bg-[#33152a]/85 px-4 py-2.5 text-highlight">
                    <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full border border-current text-xs font-bold">!</span>
                    <div className="flex min-w-0 flex-col">
                        <p className="text-sm font-bold">未提出のタスクレポートがあります</p>
                        <p className="text-[0.7rem] text-highlight/85">レポートを提出するまで、新しいタスクの開始・ツリー編集・設定変更は一時的にロックされます</p>
                    </div>
                    <Link href={`/project/${project_id}/task_report?recordId=${pendingReportId}`} className="shrink-0 rounded bg-highlight px-3 py-1 text-xs font-bold text-deep outline-none focus-visible:ring-3 focus-visible:ring-ring/50">レポートへ</Link>
                </div>
            ) }

            {/* select mode: the way back (Figma has no sidebar here) */}
            { pickMode && (
                <>
                    <Link href={`/project/${project_id}/dashboard`} aria-label="ダッシュボードへ戻る" className="absolute top-[5.2dvh] left-[4.2vw] z-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/shell/nav/logo.svg" alt="" className="h-[clamp(2.5rem,5.4dvh,4rem)] w-auto opacity-70"/>
                    </Link>
                    <Link href={`/project/${project_id}/dashboard`} aria-label="閉じてダッシュボードへ" className="absolute top-[6.4%] right-[3.8%] z-10 text-white outline-none hover:text-white/70 focus-visible:ring-3 focus-visible:ring-ring/50">
                        <X className="size-[clamp(1.75rem,2.1vw,2.5rem)]" strokeWidth={2.2}/>
                    </Link>
                    <Link href={`/project/${project_id}/dashboard`} className="absolute bottom-[5%] left-[4%] z-10 text-[clamp(.85rem,.95vw,1.15rem)] text-white/55 outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50">
                        {`< ダッシュボードへ`}
                    </Link>
                </>
            ) }

            {/* bottom: the toolbar (edit mode), reminders and read-only text */}
            <div className="pointer-events-none absolute right-0 bottom-[6.2%] left-0 z-10 flex flex-col items-center gap-3 px-4">

                { canEdit && (
                    <div className="pointer-events-auto flex flex-col items-start gap-2 self-start pl-[max(23.2%,calc(var(--nav-gutter)+1rem))]">

                        { requiresSaveAction && (
                            <div className="flex items-center gap-3 bg-[#33152a]/80 px-4 py-2 shadow-[4px_4px_4px_#00000040]">
                                <p className='text-[clamp(.85rem,.95vw,1.1rem)] text-destructive'> 保存されていない変更内容がある </p>
                                <Button size="sm" className="rounded-none" onClick={saveGraph}> 今保存する </Button>
                            </div>
                        ) }

                        <div role="toolbar" aria-label="ツリーの操作" className="flex items-center gap-[clamp(1rem,1.4vw,1.7rem)] bg-[#33152a]/65 px-[clamp(1rem,1.4vw,1.7rem)] py-3 text-white shadow-[4px_4px_4px_#00000040]">
                            <ToolButton label="新しい行動タスクを追加" onClick={addTaskAtCenter}><Plus className="size-[clamp(1.25rem,1.35vw,1.6rem)]"/></ToolButton>
                            <ToolButton label="タスク選択モードに切り替え" onClick={toggleMode}><SquarePen className="size-5"/></ToolButton>
                            <ToolButton label="選択中のタスクを削除" onClick={deleteNode} disabled={!selectedNode}><Trash2 className="size-5"/></ToolButton>
                            <ToolButton label="元に戻す" onClick={() => { undo(); handleReverseAction(); }} disabled={!canUndo}><Undo2 className="size-5"/></ToolButton>
                            <ToolButton label="やり直す" onClick={() => { redo(); handleReverseAction(); }} disabled={!canRedo}><Redo2 className="size-5"/></ToolButton>
                            <ToolButton label="保存" onClick={saveGraph} disabled={isSaving} className="text-teal"><Save className="size-5"/></ToolButton>
                        </div>

                    </div>
                ) }

                {/* Reminder of not editable during onair */}
                { hasActiveTask && (
                    <BottomNotice tone="danger">
                        <p>行動中は閲覧のみです</p>
                        { graphEditRequest && <p className="text-[0.8em]">生成された変更は行動後反映する予定</p> }
                    </BottomNotice>
                ) }

                {/* Reminder of if there is less than two node */}
                { (!readOnly && elements.nodes.length <= 1 && !isEditMode) && (
                    <BottomNotice>
                        <p> まだタスクなさそうですね！ </p>
                        <Button className="rounded-none" onClick={() => setIsEditMode(true)}> まずは作ろう </Button>
                    </BottomNotice>
                ) }

            </div>

            {/* if AI-generated content are queued, show */}
            <RequestedUpdateConfirmationPanel

                isOpen={!!editRequestForProject && canEdit}
                onConfirm={confirmEditRequest}
                onDecline={() => setGraphEditRequest( null )}
                goal={editRequestForProject?.goal}
                warnings={editRequestForProject?.warnings}
                getPreview={() => {
                    const result = getEditResult();
                    return result ? { current: elements, result } : null;
                }}

            />

            { NEXT_ACTION_ENABLED && <NextActionDialog
                projectId={project_id}
                open={nextActionOpen}
                onOpenChange={setNextActionOpen}
                origin="tree_saved"
                onChanged={state => setNextActionHighlights( planHighlights( state.saved ) )}/> }

            {/* マテリアルを紐づけ from the node menu */}
            { selectedNode && !selectedNode.data.task.isRoot && (
                <NodeMaterialsDialog project_id={project_id} node_id={selectedNode.id} taskName={selectedNode.data.task.task_name} open={materialsDialogOpen} onOpenChange={setMaterialsDialogOpen}/>
            ) }

        </div>
    );
}

/** An icon button of the tree toolbar. */
const ToolButton = ( { label, onClick, disabled, className, children }: { label: string; onClick: () => void; disabled?: boolean; className?: string; children: React.ReactNode } ) => (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
        className={cn( "cursor-pointer outline-none transition-opacity hover:opacity-70 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-35", className )}>
        {children}
    </button>
);

export default FlowClient;
