"use client"

import { cn } from "cn";
import Lightbox from "yet-another-react-lightbox";

// Import core lightbox styles
import "yet-another-react-lightbox/styles.css";

// Import Zoom and Rotate plugins
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import Rotate from "yet-another-react-lightbox/plugins/rotate";
import Inline from "yet-another-react-lightbox/plugins/inline";
import { buttonVariants } from "@/components/ui/button";
import { Download } from "lucide-react";

const ImageView = ( { src, alt = '画像', className = "", title }: { src: string, alt?: string, className?: string, title?: React.ReactNode } ) => {

    return (

        <>
            <div className="w-full flex justify-between px-3 items-center sticky top-0 z-2 bg-white py-6 border-b gap-3 shrink-0">
                { title ?? <h3 className="text-2xl"> マテリアル名 </h3> }
                <a className={cn( buttonVariants({variant: "ghost"}), "bg-green-300! py-3 px-4.5" )} href={src} target="_blank" download> ダウンロード <Download/> </a>
            </div>
            <div className={cn( className, "relative w-full flex-1 min-h-48" )}>
                <div className="absolute inset-0">
                    <Lightbox
                        slides={[{ src, alt }]}
                        plugins={[Inline, Zoom, Rotate]}
                        render={{
                            buttonPrev: () => null,
                            buttonNext: () => null,
                            buttonClose: () => null
                        }}
                        zoom={{
                            maxZoomPixelRatio: 5,
                            zoomInMultiplier: 2,
                            scrollToZoom: true,
                        }}
                        rotate={{
                            buttons: "both",
                        }}
                        styles={{ root: { "--yarl__color_backdrop": "rgba(0,0,0,0.02)" } }}
                        labels={{
                            Previous: "前へ",
                            Next: "次へ",
                            Close: "閉じる",
                            Slide: "スライド",
                            Carousel: "カルーセル",
                            Lightbox: "画像ビューア",
                            "Photo gallery": "画像ギャラリー",
                            "{index} of {total}": "{index} / {total}",
                            "Zoom in": "拡大",
                            "Zoom out": "縮小",
                            "Rotate left": "左に回転",
                            "Rotate right": "右に回転",
                        } as Record<string, string>}
                        carousel={{ finite: true }}
                        controller={{ disableSwipeNavigation: true }}
                        inline={{ style: { width: "100%", height: "100%" } }}
                        className="h-full"
                    />
                </div>
            </div>
        </>

    )

}

export default ImageView
