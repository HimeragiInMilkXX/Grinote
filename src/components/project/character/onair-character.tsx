"use client";

import RiveCharacter, { RiveCharacterHandle } from "@/components/rive/rive-character";
import { useRef } from "react";

/** The working character of the on-air screen (Figma `Section / CharacterStage`): a click makes it cheer. */
const OnAirCharacter = ( { project, className }: { project: Project; className?: string } ) => {

    const riveCharacterRef = useRef<RiveCharacterHandle>(null);

    const onMouseDown = () => {

        if( !riveCharacterRef.current ) return;

        // a little cheer while working, then back to the working loop
        riveCharacterRef.current.react( Math.random() < 0.5 ? "encouraged" : "flexing" );

    }

    return (
        <RiveCharacter ref={riveCharacterRef} character={project.activeCharacter.characters} level={Number( project.activeCharacter.level ) || 1} className={`${className ?? "size-[min(38dvh,20rem)]"} cursor-pointer`}
            onMouseDown={onMouseDown} onRiveReady={() => riveCharacterRef.current?.setHandsUp( true )}/>
    )
}

export default OnAirCharacter
