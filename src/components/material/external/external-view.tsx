"use client"

import EmbeddedBrowser from "@/components/material/external/embedded-browser"
import { SquareArrowOutUpRight } from "lucide-react"
import { MaterialTypeIcon } from "../material-ui"
import { ViewerToolbar, ViewerViewport } from "../viewer-parts"

/** Figma `Content / External`: the URL bar with the teal open button, and the embedded page below it. */
const ExternalView = ( { src, fill }: { src: string, fill?: boolean } ) => {

    return (

        <>
            <ViewerToolbar icon={<MaterialTypeIcon type="externals"/>} name={src} nameClassName="font-normal text-muted-foreground"
                end={
                    <a className="flex h-[46px] items-center justify-center gap-3 bg-teal px-6 text-[clamp(.95rem,.99vw,1.1875rem)] font-semibold whitespace-nowrap text-white outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring" href={src} target="_blank"> <SquareArrowOutUpRight className="size-5"/> 別タブに開く </a>
                }/>
            <ViewerViewport fill={fill} className="bg-white">
                <EmbeddedBrowser src={src} className="absolute inset-0"/>
            </ViewerViewport>
        </>

    )

}

export default ExternalView
