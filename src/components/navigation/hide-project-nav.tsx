"use client";

import { projectNavHiddenAtom } from "@/atoms/navigation_atoms";
import { useSetAtom } from "jotai";
import { useEffect } from "react";

/** While mounted (and `hidden`), the project sidebar is not shown. */
export default function HideProjectNav( { hidden = true }: { hidden?: boolean } ) {

    const setHidden = useSetAtom( projectNavHiddenAtom );

    useEffect( () => {

        setHidden( hidden );
        return () => setHidden( false );

    }, [ hidden, setHidden ] );

    return null;

}
