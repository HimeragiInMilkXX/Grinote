"use client"

import { TabsTrigger } from '../ui/tabs'
import { Plus, X } from 'lucide-react'
import { cn } from 'cn'

/**
 * One bookmark of the material tab rail (Figma `Tab / Material / …`, 66px high): a 5px edge (teal when selected), the icon,
 * the name and the type, and a close button. The selected bookmark is 10px wider and its text moves 5px right.
 * The tab trigger and the close button are siblings, so there are no nested buttons.
 */
const MaterialTabTrigger = ( { value, title, subtitle, icon, selected, onClose, closeLabel, unsaved = false, unsavedTitle = "保存されていないメモの変更があります", className }: {
    value: string,
    title: string,
    /** type of the material (Japanese caption); none for 資料一覧 and 新しいマテリアル */
    subtitle?: string,
    icon: React.ReactNode,
    selected: boolean,
    /** shows the × when given */
    onClose?: () => void,
    closeLabel?: string,
    unsaved?: boolean,
    unsavedTitle?: string,
    className?: string,
} ) => (

    <div data-selected={selected || undefined} className={cn( "relative flex h-[66px] shrink-0 items-center overflow-hidden rounded-r-[4px] transition-[width,background-color]", selected ? "w-full bg-surface-bookmark-active" : "w-[calc(100%-10px)] bg-surface-bookmark hover:bg-surface-bookmark-active/60", className )}>

        <span aria-hidden className={cn( "h-full w-[5px] shrink-0", selected ? "bg-teal" : "bg-field" )}/>

        <TabsTrigger value={value} title={title}
            className={cn( "h-full min-w-0 flex-1 justify-start gap-3 rounded-none border-0 bg-transparent p-0 pl-[13px] text-left text-white after:hidden hover:text-white data-active:bg-transparent data-active:text-white data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-transparent focus-visible:ring-inset", selected && "pl-[18px]" )}>

            { icon }

            <span className="flex min-w-0 flex-col justify-center gap-0.5 leading-normal">
                <span className="truncate text-[clamp(.9rem,.94vw,1.125rem)] font-semibold text-white">{ title }</span>
                { subtitle && <span className="truncate text-[clamp(.7rem,.73vw,.875rem)] font-normal text-white">{ subtitle }</span> }
            </span>

        </TabsTrigger>

        { unsaved && <span title={unsavedTitle} className="absolute top-2 right-11 size-2 rounded-full bg-destructive"/> }

        { onClose && (
            <button type="button" onClick={onClose} aria-label={closeLabel ?? `${title}を閉じる`} title={closeLabel ?? "閉じる"}
                className="flex h-[54px] w-10 shrink-0 cursor-pointer items-center justify-center text-white/90 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-ring">
                <X className="size-5"/>
            </button>
        ) }

    </div>

)

export const NewMaterialIcon = () => <Plus aria-hidden className="size-6 shrink-0 text-white"/>

export default MaterialTabTrigger
