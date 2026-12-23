"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

// Single plum theme (docs/ui-migration.md Q1): the assistant no longer has its own light/dark
// preference or the "d" shortcut. The scope wrapper stays for the assistant-only styles and fonts.
const ThemeContext = React.createContext({
  fontClassName: "",
})

export function ThemeProvider({
  children,
  fontClassName,
  className,
}: {
  children: React.ReactNode
  fontClassName: string
  className?: string
}) {
  return (
    <ThemeContext.Provider value={{ fontClassName }}>
      <div
        className={cn(
          "assistant-scope dark flex h-svh min-h-0 w-full flex-col bg-background font-sans text-foreground",
          fontClassName,
          className
        )}
        style={{ colorScheme: "dark" }}
      >
        {children}
      </div>
    </ThemeContext.Provider>
  )
}

// Shared UI portals stay unchanged. Their render hooks place this scope
// around the actual popup, which retains every Base UI prop and its ref.
export function AssistantPopup(props: React.ComponentPropsWithRef<"div">) {
  const { fontClassName } = React.useContext(ThemeContext)

  return (
    <div
      className={cn("assistant-scope dark contents", fontClassName)}
      style={{ colorScheme: "dark" }}
    >
      <div {...props} />
    </div>
  )
}
