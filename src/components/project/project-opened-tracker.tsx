"use client"

import { markProjectOpened } from "@/lib/projects/opened"
import { useEffect } from "react"

/** Records that the project was opened (once per project per mount of the project layout). */
export default function ProjectOpenedTracker( { projectId }: { projectId: string } ) {

    useEffect( () => {

        void markProjectOpened( projectId )

    }, [ projectId ] )

    return null

}
