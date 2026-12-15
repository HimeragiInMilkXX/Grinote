"use client"

import { usePathname } from "next/navigation"

/** Hides the drawer (and its Chat) on the counselling page, which mounts its own Chat. */
export default function AssistantDrawerHost({ children }: { children: React.ReactNode }) {

    const pathname = usePathname()

    return pathname.endsWith("/roadmap-counselling") ? null : children

}
