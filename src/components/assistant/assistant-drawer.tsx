"use client"

import { Geist, Geist_Mono } from "next/font/google"

import { ThemeProvider } from "@/components/assistant/theme-provider"
import "@/components/assistant/styles/assistant.css"
import { Drawer, DrawerContent, DrawerTrigger } from "@/components/ui/drawer"
import { Maximize2, Minimize2 } from "lucide-react"
import { useState } from "react"
import { cn } from "cn"
import { atom, useAtom } from "jotai"

const fontSans = Geist({ subsets: ["latin"], variable: "--font-sans" })
const fontMono = Geist_Mono({
    subsets: ["latin"],
    variable: "--font-geist-mono",
})

export const assistantDrawerOpenAtom = atom<boolean>(false);

export default function AssistantDrawer( { children }: { children: React.ReactElement}) {

    const [ isMaximized, setIsMaximized ] = useState(false);

    const [ open, setOpen ] = useAtom(assistantDrawerOpenAtom);

    return (

        <Drawer swipeDirection="right" onOpenChangeComplete={() => setIsMaximized(false)} open={open} onOpenChange={setOpen}>
            <DrawerTrigger render={
                <button
                    type="button"
                    aria-label="アシスタントを開く"
                    className="absolute right-[clamp(1rem,2vw,2.5rem)] bottom-[clamp(1rem,2vw,2.5rem)] z-20 size-[clamp(3rem,3.44vw,4.125rem)] cursor-pointer rounded-full outline-none transition-transform hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50">
                    {/* Figma Button / OpenAssistant */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/shell/open-assistant.svg" alt="" aria-hidden className="size-full"/>
                </button>}/>
            <DrawerContent
                className={cn(
                    "rounded-none border-0 bg-panel transition-[width,transform,height,opacity,filter] after:bg-panel data-[swipe-direction=right]:rounded-none data-[swipe-direction=right]:border-l-0",
                    isMaximized && "data-[swipe-axis=x]:sm:[--drawer-content-width:50vw]"
                )}
            >
                <button
                    type="button"
                    aria-label={isMaximized ? "元のサイズに戻す" : "拡大する"}
                    onClick={() => setIsMaximized(v => !v)}
                    className="absolute top-4 left-4 z-10 flex h-6 w-[30px] cursor-pointer items-center justify-center rounded-lg text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                    {isMaximized ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                </button>
                <ThemeProvider fontClassName={`${fontSans.variable} ${fontMono.variable}`} className="bg-transparent">
                    {children}
                </ThemeProvider>
            </DrawerContent>
        </Drawer>

    )

}