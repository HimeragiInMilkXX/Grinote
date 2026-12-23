"use client"

import { useState, useEffect } from "react";

import WavesurferPlayer from '@wavesurfer/react'
import WaveSurfer from "wavesurfer.js";

import { Slider } from "@/components/ui/slider"
import { Pause, Play, RotateCcw, Volume1, Volume2, VolumeOff, ZoomIn } from "lucide-react";
import { cn } from "cn";
import { MaterialTypeIcon } from "../material-ui";
import { toolButtonClass, ViewerToolbar, ViewerViewport } from "../viewer-parts";

// Base UI sliders report `number | readonly number[]`; we only use single-thumb sliders
const firstValue = ( value: number | readonly number[] ) => typeof value === "number" ? value : value[0]

const clock = ( seconds: number ) => {

    const s = Math.max( 0, Math.floor( seconds ) );

    return `${Math.floor( s / 60 )}:${String( s % 60 ).padStart( 2, "0" )}`;

}

/**
 * Figma `Content / Media`: the recording (wavesurfer waveform), the elapsed time and the length above the seek bar,
 * and the transport (play / restart) with the status on the right. The volume and zoom sliders stay between them.
 */
const AudioView = ( { src, name, fill }: { src: string, name: string, fill?: boolean } ) => {

    const [ wavesurfer, setWavesurfer ] = useState<WaveSurfer | null>(null);
    const [ isPlaying, setIsPlaying ] = useState(false);
    const [ time, setTime ] = useState( 0 );
    const [ duration, setDuration ] = useState( 0 );

    const onReady = ( ws: WaveSurfer ) => {

        setWavesurfer( ws )
        setIsPlaying(false)
        setDuration( ws.getDuration() )

    }

    const onPlayPause = () => {

        wavesurfer?.playPause();

    }

    const restart = () => {

        wavesurfer?.setTime( 0 );
        setTime( 0 );

    }

    // Zoom
    const [ minPxPerSec, setMinPxPerSec ] = useState(0);

    useEffect( () => {

        wavesurfer?.zoom(minPxPerSec)

    }, [ minPxPerSec, wavesurfer ])

    // Volume
    const [ volume, setVolume ] = useState(0.5);

    useEffect( () => {

        wavesurfer?.setVolume(volume);

    }, [ volume, wavesurfer ])

    return (

        <>
            <ViewerToolbar icon={<MaterialTypeIcon type="playables"/>} name={name}/>

            <ViewerViewport fill={fill}>

                <div className="absolute inset-0 flex flex-col justify-center gap-[clamp(1rem,2.6dvh,1.75rem)] overflow-auto px-[clamp(1.25rem,6.5%,5rem)] py-6">

                    <WavesurferPlayer
                        height={clamp( 120, 194 )}
                        waveColor="#c4b4f666"
                        progressColor="#c4b4f6"
                        cursorColor="#00bd9d"
                        barWidth={3}
                        barGap={3}
                        barRadius={2}
                        url={src}
                        onReady={onReady}
                        onPlay={() => setIsPlaying(true)}
                        onPause={() => setIsPlaying(false)}
                        onTimeupdate={( _ws, t ) => setTime( t )}
                    />

                    {/* time ruler and seek bar */}
                    <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-[19px] leading-normal font-semibold text-white tabular-nums">
                            <span>{ clock( time ) }</span>
                            <span>{ clock( duration ) }</span>
                        </div>
                        <Slider aria-label="再生位置" value={[ Math.min( time, duration || 0 ) ]} max={duration || 1} step={0.01}
                            onValueChange={( value ) => { const t = firstValue( value ); wavesurfer?.setTime( t ); setTime( t ); }} className="grow"/>
                    </div>

                    {/* transport */}
                    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">

                        <div className="flex items-center gap-3">
                            <button type="button" onClick={onPlayPause} aria-label={ isPlaying ? "一時停止" : "再生" }
                                className="flex h-[54px] w-[66px] cursor-pointer items-center justify-center bg-teal text-white outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring">
                                { isPlaying ? <Pause className="size-6 fill-current"/> : <Play className="size-6"/> }
                            </button>
                            <button type="button" onClick={restart} aria-label="最初から" title="最初から" className={cn( toolButtonClass, "w-12 px-0" )}><RotateCcw className="size-5"/></button>
                        </div>

                        <div className="flex min-w-48 flex-1 items-center justify-center gap-6">
                            {/* Volume */}
                            <div className="flex w-36 items-center gap-1.5 text-white">
                                { volume >= 0.5 ? <Volume2 size={18}/> : volume > 0 ? <Volume1 size={18}/> : <VolumeOff size={18}/> }
                                <Slider aria-label="音量" value={[volume]} max={1} onValueChange={(value) => setVolume(firstValue(value))} step={0.01} className="grow"/>
                            </div>
                            {/* Zoom */}
                            <div className="flex w-36 items-center gap-1.5 text-white">
                                <ZoomIn size={18}/>
                                <Slider aria-label="波形の拡大" value={[minPxPerSec]} max={400} onValueChange={(value) => setMinPxPerSec(firstValue(value))} step={1} className="grow"/>
                            </div>
                        </div>

                        <p className="w-[72px] text-right text-[18px] font-medium text-muted-foreground">{ isPlaying ? "再生中" : "一時停止" }</p>

                    </div>

                </div>

            </ViewerViewport>
        </>
    )

}

/** Waveform height: 194px in Figma, lower on short windows. */
const clamp = ( min: number, max: number ) => typeof window === "undefined" ? max : Math.max( min, Math.min( max, Math.round( window.innerHeight * 0.18 ) ) );

export default AudioView
