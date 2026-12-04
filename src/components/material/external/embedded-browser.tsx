"use client"

const EmbeddedBrowser = ( { className = '', src }: { className?: string, src: string } ) => {

    return (
        <iframe
        
            src={src}
            title="Embedded Browser"
            className={`${className} w-full h-full min-h-0 border-none pb-3 overflow-hidden`}

        />
    )

}

export default EmbeddedBrowser
