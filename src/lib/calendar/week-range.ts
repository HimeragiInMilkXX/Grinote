function parseKey( key: string ) {

    return { y: Number( key.slice( 0, 4 ) ), m: Number( key.slice( 5, 7 ) ), d: Number( key.slice( 8, 10 ) ) };

}

/** "2026年11月23日 – 29日", "2026年11月30日 – 12月6日", "2026年12月28日 – 2027年1月3日" */
export function formatWeekRange( startKey: string, endKey: string ) {

    const a = parseKey( startKey );
    const b = parseKey( endKey );

    const end = a.y !== b.y ? `${b.y}年${b.m}月${b.d}日` : a.m !== b.m ? `${b.m}月${b.d}日` : `${b.d}日`;

    return `${a.y}年${a.m}月${a.d}日 – ${end}`;

}
