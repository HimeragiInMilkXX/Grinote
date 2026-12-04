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
        <div>
            <RiveCharacter ref={riveCharacterRef} character={project.characters} level={Number( project.character_level ) || 1} className="h-full"
                onMouseDown={onMouseDown} onRiveReady={() => riveCharacterRef.current?.setHandsUp( true )}/>
        </div>
    )
}

export default OnAirCharacter
