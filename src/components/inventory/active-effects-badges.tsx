"use client";

import { useEffect, useState } from "react";
import { useAtomValue } from "jotai";
import { inventoryVersionAtom } from "@/atoms/inventory_atoms";
import { getActiveEffects } from "@/lib/inventory/actions";
import type { ActiveEffectView } from "@/lib/inventory/effects";
import { ActiveEffects } from "./active-effects";

/** Active enhancement effects of a project, loaded on the client (tree corner). Hidden when none. */
export function ActiveEffectsBadges( { projectId }: { projectId: string } ) {

    const [ effects, setEffects ] = useState<ActiveEffectView[]>( [] );
    const version = useAtomValue( inventoryVersionAtom );

    useEffect( () => {
        let live = true;
        getActiveEffects( projectId ).then( e => { if( live ) setEffects( e ); } ).catch( () => {} );
        return () => { live = false; };
    }, [ projectId, version ] );

    if( !effects.length ) return null;

    return (
        <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-muted-foreground">発動中の効果</span>
            <ActiveEffects effects={effects} compact/>
        </div>
    );

}
