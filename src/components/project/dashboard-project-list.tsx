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

    const current = projects?.filter(project => project.status === "active" || project.status === "paused") ?? [];
    const history = projects?.filter(project => project.status === "completed" || project.status === "archived") ?? [];
    return (
        <div className="w-full max-h-[70dvh] overflow-y-auto flex flex-col gap-1.5 pr-1">

            {current.map(project => <ProjectCard project={project} key={project.id}/>)}
            {history.length > 0 && (
                <details className="rounded-xl border p-3">
                    <summary className="cursor-pointer text-sm font-medium">完了・アーカイブ（{history.length}件）</summary>
                    <div className="mt-3 grid gap-2">{history.map(project => <ProjectCard project={project} key={project.id}/>)}</div>
                </details>
            )}

        </div>
    )

}

export default DashboardProjectList
