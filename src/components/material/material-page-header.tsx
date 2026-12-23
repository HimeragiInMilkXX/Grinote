import { cn } from "@/lib/utils";

/** Content frame of one tab (Figma `Layout / ActiveTabContent`: 88% plum panel, 40px padding, 22px gap). */
export const MaterialPanel = ( { className, children, ...props }: React.ComponentProps<"div"> ) => (

    <div {...props} className={cn( "flex h-full min-h-0 min-w-0 flex-col gap-[22px] overflow-hidden border border-surface-dark bg-surface-panel p-[clamp(1.25rem,2.08vw,2.5rem)]", className )}>
        {children}
    </div>

)

/** Figma `Layout / WorkspaceHeader`: breadcrumb (プロジェクト / name) and the 48px title, with something at the right (type badge, count…). */
export const MaterialPageHeader = ( { projectName, title, end }: { projectName: string, title: React.ReactNode, end?: React.ReactNode } ) => (

    <header className="flex h-[100px] shrink-0 flex-col gap-[7px]">

        <div className="flex h-[27px] items-center gap-[15px] text-[18px] leading-normal whitespace-nowrap text-muted-foreground">
            <span className="font-medium">プロジェクト</span>
            <span aria-hidden>/</span>
            <span className="min-w-0 truncate text-[19px] font-medium text-white">{ projectName }</span>
        </div>

        <div className="flex h-[62px] items-center justify-between gap-6">
            <h1 className="min-w-0 truncate text-[clamp(1.75rem,2.5vw,3rem)] leading-normal font-semibold text-white">{ title }</h1>
            { end }
        </div>

    </header>

)
