"use client";

import RiveCharacter, { RiveCharacterHandle } from "@/components/rive/rive-character";
import { OnAirRecord } from "@/types/records";
import { useCallback, useRef } from "react";

const ProjectDashboardCharacter = ( { activeTask, project, className }: { activeTask: OnAirRecord | null, project: Project, className?: string } ) => {

    const riveCharacterRef = useRef<RiveCharacterHandle>(null);

    const onRiveReady = useCallback( () => {

        if( !riveCharacterRef.current  ) return;

        riveCharacterRef.current?.setHandsUp( !!activeTask )

    }, [activeTask])

    return (
        // fixed responsive size: it no longer follows the height of the card columns
        <div className="flex justify-center self-center">
            <RiveCharacter character={project.activeCharacter.characters} level={Number( project.activeCharacter.level ) || 1} ref={riveCharacterRef} className={className ?? "size-[min(42dvh,22rem)]"} onRiveReady={onRiveReady}/>
        </div>
    )
}

export default ProjectDashboardCharacter
