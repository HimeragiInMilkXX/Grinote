"use client"

import { useSetAtom } from "jotai/react"
import { currentMaterialTabAtom, openedMaterialTabsAtom } from "../material/material-tabs"
import ProjectCard from "./project-card"
import { useEffect } from "react"
import { assistantHistoryAtom } from "@/providers/chat-provider"

interface Props {

    projects: Project[] | null

}

const DashboardProjectList = ( { projects }: Props ) => {

    // Reset Material Tabs
    const setMaterialOpenedTabs = useSetAtom( openedMaterialTabsAtom );
    const setMaterialCurrentTab = useSetAtom( currentMaterialTabAtom );

    // Reset Chat
    const setAssistantHistory = useSetAtom( assistantHistoryAtom );

    useEffect( () => {

        setMaterialCurrentTab( "list" )
        setMaterialOpenedTabs([])
        setAssistantHistory(undefined);

    }, [projects])

    return (
        <div className="w-full max-h-[70dvh] overflow-y-auto flex flex-col gap-1.5 pr-1">

            {

                projects?.map( project => (

                    <ProjectCard project={project} key={project.id} />

                ))

            }

        </div>
    )

}

export default DashboardProjectList
