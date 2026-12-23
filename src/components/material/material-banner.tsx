import { cn } from "@/lib/utils"

/** Figma `Banner / MaterialAndResetStatus`: a boxed notice, amber for a warning and red for a failure. */
const MaterialBanner = ( { tone, title, children, className }: { tone: "warning" | "error", title: string, children?: React.ReactNode, className?: string } ) => (

    <div role={tone === "error" ? "alert" : "status"} className={cn( "flex flex-col gap-2 rounded-lg border bg-selected p-3 leading-normal", tone === "error" ? "border-destructive/65" : "border-highlight/65", className )}>
        <p className={cn( "text-[13px] font-semibold", tone === "error" ? "text-destructive" : "text-highlight" )}>{ title }</p>
        { children && <p className="text-[11px] text-white/80">{ children }</p> }
    </div>

)

export default MaterialBanner

/** The unsaved-memo notice (shown above a memo editor while it has changes). */
export const UnsavedMemoBanner = ( { className }: { className?: string } ) => (

    <MaterialBanner tone="warning" title="未保存の変更があります" className={className}> 保存せずに移動するとメモの編集内容が失われます </MaterialBanner>

)
