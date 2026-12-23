/** "05:00" / "1:02:03" (the clock of the work timer and the mini timer). */
export function formatClock( ms: number ) {
    const total = Math.max( 0, Math.floor( ms / 1000 ) );
    const h = Math.floor( total / 3600 );
    const m = Math.floor( ( total % 3600 ) / 60 );
    const s = total % 60;
    const pad = ( n: number ) => String( n ).padStart( 2, "0" );
    return h > 0 ? `${h}:${pad( m )}:${pad( s )}` : `${pad( m )}:${pad( s )}`;
}

/** "00:05:00" / "01:02:03": the mini timer always shows hours. */
export function formatClockHms( ms: number ) {
    const total = Math.max( 0, Math.floor( ms / 1000 ) );
    const pad = ( n: number ) => String( n ).padStart( 2, "0" );
    return `${pad( Math.floor( total / 3600 ) )}:${pad( Math.floor( ( total % 3600 ) / 60 ) )}:${pad( total % 60 )}`;
}
