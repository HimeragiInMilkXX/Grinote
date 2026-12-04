import { describe, expect, it } from "vitest";
import type { Edge } from "@xyflow/react";
import type { TaskNodeType } from "@/types/flow";
import { estimateNodeSize, getLayoutedElements, NODE_BOX } from "./layout";
import { makeTreeEdge, TASK_DEFAULTS } from "./tree-changes";

const node = ( id: string, task_name: string, extra: Partial<TaskNodeType> = {} ): TaskNodeType => ({
    id,
    type: "taskNode",
    position: { x: 0, y: 0 },
    data: { label: task_name, task: { ...TASK_DEFAULTS, task_name, isAction: true } },
    ...extra,
});

type Box = { id: string, x: number, y: number, w: number, h: number };

const boxes = ( nodes: TaskNodeType[], size: ( n: TaskNodeType ) => { width: number, height: number } ): Box[] =>
    nodes.map( n => {
        const { width, height } = size( n );
        return { id: n.id, x: n.position.x, y: n.position.y, w: width, h: height };
    } );

const overlapping = ( list: Box[] ) => {
    const hits: string[] = [];
    for( let i = 0; i < list.length; i++ ) for( let j = i + 1; j < list.length; j++ ) {
        const a = list[i], b = list[j];
        if( a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h ) hits.push( `${a.id}×${b.id}` );
    }
    return hits;
};

const LONG = "ギターの基礎練習を毎日欠かさず続けて、コードチェンジをスムーズにできるようにする（Am→C→G→Em）";

describe( "estimateNodeSize", () => {

    it( "keeps short labels at the minimum width and one line", () => {
        expect( estimateNodeSize( "練習" ) ).toEqual( { width: NODE_BOX.minWidth, height: 44 } );
    } );

    it( "caps the width and wraps long labels to at most 3 lines", () => {
        const { width, height } = estimateNodeSize( LONG.repeat( 3 ) );
        expect( width ).toBe( NODE_BOX.maxWidth );
        expect( height ).toBe( NODE_BOX.maxLines * NODE_BOX.lineHeight + NODE_BOX.paddingY + NODE_BOX.border );
    } );

    it( "counts full-width glyphs wider than ASCII", () => {
        expect( estimateNodeSize( "あ".repeat( 15 ) ).width ).toBeGreaterThan( estimateNodeSize( "a".repeat( 15 ) ).width );
    } );

} );

describe( "getLayoutedElements", () => {

    // root → 3 branches, the middle one with 25 children of mixed label lengths
    const build = () => {
        const nodes: TaskNodeType[] = [ node( "root", "ギターを弾けるようになる" ) ];
        const edges: Edge[] = [];
        for( const b of [ "b1", "b2", "b3" ] ) {
            nodes.push( node( b, `${b} ${LONG}` ) );
            edges.push( makeTreeEdge( "root", b ) );
        }
        for( let i = 0; i < 25; i++ ) {
            const id = `c${i}`;
            nodes.push( node( id, i % 3 === 0 ? `${LONG} #${i}` : i % 3 === 1 ? `Practice scale ${i}` : `短い${i}` ) );
            edges.push( makeTreeEdge( "b2", id ) );
        }
        return { nodes, edges };
    };

    it( "gives no overlapping boxes for long labels and 25 siblings", () => {
        const { nodes, edges } = build();
        const result = getLayoutedElements( nodes, edges );
        const hits = overlapping( boxes( result.nodes, n => estimateNodeSize( n.data.task.task_name ) ) );
        expect( hits ).toEqual( [] );
    } );

    it( "uses measured sizes when the nodes have been rendered", () => {
        const { nodes, edges } = build();
        // Rendered much taller than the estimate: siblings must still not overlap
        const measured = nodes.map( n => ({ ...n, measured: { width: 230, height: 90 } }) );
        const result = getLayoutedElements( measured, edges );
        expect( overlapping( boxes( result.nodes, () => ({ width: 230, height: 90 }) ) ) ).toEqual( [] );

        // Each node is offset by its own half-size: siblings of one rank share a center line
        const children = result.nodes.filter( n => n.id.startsWith( "c" ) );
        const centers = new Set( children.map( n => n.position.x + 115 ) );
        expect( centers.size ).toBe( 1 );
    } );

    it( "offsets each node by its own size", () => {
        const nodes = [
            node( "root", "root", { measured: { width: 300, height: 100 } } ),
            node( "a", "a", { measured: { width: 150, height: 44 } } ),
            node( "b", "b", { measured: { width: 220, height: 80 } } ),
        ];
        const edges = [ makeTreeEdge( "root", "a" ), makeTreeEdge( "root", "b" ) ];
        const { nodes: out } = getLayoutedElements( nodes, edges );
        const a = out.find( n => n.id === "a" )!, b = out.find( n => n.id === "b" )!;
        // Same rank: centers line up even though the widths differ
        expect( a.position.x + 75 ).toBeCloseTo( b.position.x + 110 );
        expect( overlapping( [
            { id: "a", x: a.position.x, y: a.position.y, w: 150, h: 44 },
            { id: "b", x: b.position.x, y: b.position.y, w: 220, h: 80 },
        ] ) ).toEqual( [] );
    } );

    it( "lays out left to right with handles on the sides and keeps the edges", () => {
        const { nodes, edges } = build();
        const result = getLayoutedElements( nodes, edges );
        const x = ( id: string ) => result.nodes.find( n => n.id === id )!.position.x;
        expect( x( "root" ) ).toBeLessThan( x( "b2" ) );
        expect( x( "b2" ) ).toBeLessThan( x( "c0" ) );
        expect( result.nodes.every( n => n.sourcePosition === "right" && n.targetPosition === "left" ) ).toBe( true );
        expect( result.edges ).toBe( edges );
    } );

    it( "ignores edges to missing nodes", () => {
        const nodes = [ node( "root", "root" ), node( "a", "a" ) ];
        const edges = [ makeTreeEdge( "root", "a" ), makeTreeEdge( "a", "ghost" ) ];
        const { nodes: out } = getLayoutedElements( nodes, edges );
        expect( out.every( n => Number.isFinite( n.position.x ) && Number.isFinite( n.position.y ) ) ).toBe( true );
    } );

} );
