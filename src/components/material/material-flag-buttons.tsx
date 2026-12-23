"use client"

import { Heart, Pin } from "lucide-react"
import { cn } from "@/lib/utils"

/** Heart (favourite) and pin icon buttons. `tool`: the 44px square buttons of the viewer header (like the Figma tool buttons). */
export const MaterialFlagButtons = ( { isFavourite, isPinned, onFavourite, onPin, size = 16, className = "", tool = false }: {
    isFavourite: boolean,
    isPinned: boolean,
    onFavourite: () => void,
    onPin: () => void,
    size?: number,
    className?: string,
    tool?: boolean,
} ) => {

    const button = cn( "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring", tool ? "flex size-11 items-center justify-center bg-transparent hover:bg-surface-control" : "rounded p-1 hover:bg-selected" );

    return (
        <div className={cn( "flex items-center gap-1", tool && "gap-[9px]", className )}>
            <button type="button" title={isFavourite ? "お気に入り解除" : "お気に入り"} aria-label={isFavourite ? "お気に入り解除" : "お気に入り"} aria-pressed={isFavourite}
                onClick={e => { e.stopPropagation(); onFavourite(); }}
                className={button}>
                <Heart size={size} className={cn( isFavourite ? "fill-rose text-rose" : tool ? "text-white" : "text-muted-foreground" )} />
            </button>
            <button type="button" title={isPinned ? "ピン留め解除" : "ピン留め"} aria-label={isPinned ? "ピン留め解除" : "ピン留め"} aria-pressed={isPinned}
                onClick={e => { e.stopPropagation(); onPin(); }}
                className={button}>
                <Pin size={size} className={cn( isPinned ? "rotate-45 fill-teal text-teal" : tool ? "text-white" : "text-muted-foreground" )} />
            </button>
        </div>
    )

}
