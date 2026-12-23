"use client"

import { VideoPlayer } from '@videojs/react/video';
import { YouTubeVideo } from '@videojs/react/media/youtube-video';
import { VideoSkin } from '@/components/videojs/video/skin';
import { I18nProvider } from '@videojs/react/i18n';
import { MaterialTypeIcon } from "../material-ui";
import { ViewerToolbar, ViewerViewport } from "../viewer-parts";

const VideoView = ( { src, name, fill }: { src: string, name: string, fill?: boolean } ) => {

    return (
        <>
            <ViewerToolbar icon={<MaterialTypeIcon type="playables"/>} name={name}/>
            <ViewerViewport fill={fill}>
                <div className="absolute inset-0 flex items-center justify-center overflow-auto bg-black">
                    <I18nProvider locale="ja">
                        <VideoPlayer>
                            <VideoSkin className="aspect-video max-h-full max-w-full">
                                <YouTubeVideo src={src} />
                            </VideoSkin>
                        </VideoPlayer>
                    </I18nProvider>
                </div>
            </ViewerViewport>
        </>
    )

}

export default VideoView
