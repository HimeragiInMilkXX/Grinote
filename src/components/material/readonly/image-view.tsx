"use client"

import Lightbox from "yet-another-react-lightbox";

// Import core lightbox styles
import "yet-another-react-lightbox/styles.css";

// Import Zoom and Rotate plugins
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import Rotate from "yet-another-react-lightbox/plugins/rotate";
import Inline from "yet-another-react-lightbox/plugins/inline";
import { Download } from "lucide-react";
import { MaterialTypeIcon } from "../material-ui";
import { toolButtonClass, ViewerToolbar, ViewerViewport } from "../viewer-parts";
import { cn } from "cn";

const ImageView = ( { src, alt = '画像', name, fill }: { src: string, alt?: string, name: string, fill?: boolean } ) => {

    return (

        <>
            <ViewerToolbar icon={<MaterialTypeIcon type="readonlys"/>} name={name}
                end={ <a className={toolButtonClass} href={src} target="_blank" download> <Download className="size-5"/> ダウンロード </a> } />
            <ViewerViewport fill={fill} className={cn( "[&_.yarl__container]:bg-transparent" )}>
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
                        styles={{ root: { "--yarl__color_backdrop": "transparent" } }}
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
            </ViewerViewport>
        </>

    )

}

export default ImageView
