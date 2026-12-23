"use client"

const EmbeddedBrowser = ( { className = '', src }: { className?: string, src: string } ) => {

    return (
        <iframe
        
            src={src}
            title="埋め込みブラウザ"
            className={`${className} w-full h-full min-h-0 border-none overflow-hidden`}

        />
    )

}

export default EmbeddedBrowser
