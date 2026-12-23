"use client"

import { Geist, Geist_Mono } from "next/font/google"
import { ThemeProvider } from "@/components/assistant/theme-provider"
import "@/components/assistant/styles/assistant.css"

const fontSans = Geist({ subsets: ["latin"], variable: "--font-sans" })
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" })

/** The assistant theme for a Chat rendered inline on a page. */
export default function AssistantPageShell({ children, embedded = false }: { children: React.ReactNode; embedded?: boolean }) {

    return (
        <ThemeProvider
            fontClassName={`${fontSans.variable} ${fontMono.variable}`}
            className={embedded ? "h-full bg-transparent" : undefined}
        >
            {children}
        </ThemeProvider>
    )

}
