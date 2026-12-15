import "server-only";

import { cookies } from "next/headers";
import { phaseCookieName } from "./roadmap";

/** The phase a page should show: the `?phase` query wins, else the phase remembered by the picker cookie. */
export async function requestedPhase( projectId: string, query: string | string[] | undefined ): Promise<string | string[] | undefined> {

    if( query !== undefined ) return query;

    return ( await cookies() ).get( phaseCookieName( projectId ) )?.value;

}
