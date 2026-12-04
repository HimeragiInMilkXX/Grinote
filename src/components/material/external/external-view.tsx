"use client"

import EmbeddedBrowser from "@/components/material/external/embedded-browser"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "cn"
import { SquareArrowOutUpRight } from "lucide-react"

const ExternalView = ( { src, className = "", title }: { src: string, className?: string, title?: React.ReactNode } ) => {

    return (

        <>
            <div className="w-full flex justify-between px-3 items-center sticky top-0 z-2 bg-white py-6 border-b gap-3 shrink-0">
                { title ?? <h3 className="text-2xl"> マテリアル名 </h3> }
                <a className={cn( buttonVariants({variant: "ghost"}), "bg-green-300! py-3 px-4.5" )} href={src} target="_blank"> 別タブに開く <SquareArrowOutUpRight/> </a>
            </div>
            <div className={cn( className, "flex flex-col gap-3 w-full flex-1 min-h-0" )}>
                <EmbeddedBrowser src={src} className="flex-1"/>
            </div>
        </>

    )

}

export default ExternalView
