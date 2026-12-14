"use client";

import RiveCharacter, { RiveCharacterHandle } from "@/components/rive/rive-character";
import { useRef } from "react";

const OnAirCharacter = ( { project }: { project: Project } ) => {

    const riveCharacterRef = useRef<RiveCharacterHandle>(null);

    const onMouseDown = () => {

        if( !riveCharacterRef.current ) return;

        // a little cheer while working, then back to the working loop
        riveCharacterRef.current.react( Math.random() < 0.5 ? "encouraged" : "flexing" );

    }

    return (
        // a real size: the rive canvas has no intrinsic height
        <div className="flex flex-col items-center gap-1">
            <RiveCharacter ref={riveCharacterRef} character={project.activeCharacter.characters} level={Number( project.activeCharacter.level ) || 1} className="size-[min(38dvh,20rem)] cursor-pointer"
                onMouseDown={onMouseDown} onRiveReady={() => riveCharacterRef.current?.setHandsUp( true )}/>
            <p className="text-xs text-muted-foreground">{ project.activeCharacter.given_name ? `${project.activeCharacter.given_name}も一緒にがんばっています` : "一緒にがんばっています" }</p>
        </div>
    )
}

export default OnAirCharacter
