/** Pure helpers for the chat PDF export (no React, so they are unit-tested). */

export type ExportBlock = { kind: "heading" | "paragraph" | "bullet" | "code"; text: string };
export type ExportMessage = { role: "user" | "assistant" | "system"; blocks: ExportBlock[]; steps: string[] };

type Part = { type: string; text?: string };
type Message = { role: string; parts?: Part[] };

const inline = ( text: string ) => text
    .replace( /!\[([^\]]*)\]\([^)]*\)/g, "$1" )
    .replace( /\[([^\]]+)\]\(([^)]*)\)/g, "$1" )
    .replace( /(\*\*|__)(.*?)\1/g, "$2" )
    .replace( /(?<![*\w])\*(?!\s)(.*?)\*(?!\w)/g, "$1" )
    .replace( /`([^`]*)`/g, "$1" );

/** Markdown turned into simple headings, paragraphs and bullets (tables and nesting are flattened). */
export function markdownToBlocks( markdown: string ): ExportBlock[] {

    const blocks: ExportBlock[] = [];
    let paragraph: string[] = [];
    let code: string[] | null = null;

    const flush = () => {
        if( paragraph.length ) blocks.push( { kind: "paragraph", text: inline( paragraph.join( "\n" ) ) } );
        paragraph = [];
    };

    for( const line of markdown.replace( /\r\n?/g, "\n" ).split( "\n" ) ) {

        if( /^\s*```/.test( line ) ) {
            if( code ) { blocks.push( { kind: "code", text: code.join( "\n" ) } ); code = null; }
            else { flush(); code = []; }
            continue;
        }
        if( code ) { code.push( line ); continue; }

        const heading = /^\s{0,3}#{1,6}\s+(.*)$/.exec( line );
        const bullet = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec( line );

        if( heading ) { flush(); blocks.push( { kind: "heading", text: inline( heading[ 1 ] ) } ); }
        else if( bullet ) { flush(); blocks.push( { kind: "bullet", text: inline( bullet[ 1 ] ) } ); }
        else if( !line.trim() ) flush();
        else paragraph.push( line.trim() );

    }

    if( code ) blocks.push( { kind: "code", text: code.join( "\n" ) } );
    flush();

    return blocks;

}

/** One message: its text as blocks, tool calls as one-line labels, reasoning left out. */
export function messageToExport( message: Message ): ExportMessage {

    const text = ( message.parts ?? [] ).filter( part => part.type === "text" && part.text ).map( part => part.text as string ).join( "\n\n" );
    const steps = ( message.parts ?? [] ).filter( part => part.type.startsWith( "tool-" ) ).map( part => `ツール：${part.type.slice( 5 )}` );

    return { role: message.role as ExportMessage[ "role" ], blocks: markdownToBlocks( text ), steps: [ ...new Set( steps ) ] };

}

export function exportFileName( now: Date = new Date() ): string {

    const p = ( n: number ) => String( n ).padStart( 2, "0" );

    return `grinote-chat-${now.getFullYear()}${p( now.getMonth() + 1 )}${p( now.getDate() )}-${p( now.getHours() )}${p( now.getMinutes() )}.pdf`;

}
