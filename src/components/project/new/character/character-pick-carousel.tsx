"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Carousel, CarouselApi, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import Image from "next/image";
import { useEffect, useImperativeHandle, useState } from "react";
import { characterThumbnail } from "@/lib/character/level";
import { FOOD_BY_KEY, itemImage } from "@/lib/inventory/catalog";

export interface CharacterPickCarouselHandle {

    getPickedCharacterId: () => number;

}

interface CharacterPickCarouselProps {

    ref?: React.Ref<CharacterPickCarouselHandle>;
    characters: CharacterSummary[] | null

}

const CharacterPickCarousel = ( { ref, characters }: CharacterPickCarouselProps ) => {

    const [ api, setApi ] = useState<CarouselApi>();
    const [ pickedIndex, setPickedIndex ] = useState<number>(0);

    useEffect( () => {

        if( !api ) return;

        const onSelect = () => setPickedIndex( api.selectedScrollSnap() );

        onSelect();
        api.on("select", onSelect);

        return () => { api.off("select", onSelect) };

    }, [api] )

    useImperativeHandle( ref, () => ({

        // Use the actual character id rather than assuming ids match carousel order
        getPickedCharacterId: () => characters?.[pickedIndex]?.id ?? 1

    }))

    return (
        <Carousel className="w-full [*]:select-none" opts={{ loop: true }} setApi={setApi}>
            <CarouselContent>
                {characters?.map((char) => (
                    <CarouselItem key={char.id}>
                        <div className="p-1">
                            <Card className="py-0">
                                <CardContent className={`flex aspect-square items-end justify-end p-6 relative`}>
                                    <Image
                                        src={characterThumbnail( char )}
                                        alt={char.name}
                                        fill
                                        priority
                                        quality={100}
                                        className="object-cover object-top"
                                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                                    />

                                    <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0)_0%,rgba(255,255,255,1)_100%)] z-1"></div>

                                    <section className="z-1 flex gap-3 items-end flex-col" >

                                        <h3 className="text-4xl font-bold flex items-end gap-3"> <p className="text-xl font-normal"> {char.group} </p> {char.name} </h3>
                                        <p className="text-xl font-light"> {char.description} </p>
                                        <FoodPreferenceRow label="好物" keys={char.preferred_foods}/>
                                        <FoodPreferenceRow label="苦手" keys={char.disliked_foods}/>

                                    </section>
                                </CardContent>
                            </Card>
                        </div>
                    </CarouselItem>
                ))}
            </CarouselContent>
            <CarouselPrevious className="-left-3"/>
            <CarouselNext className="-right-3"/>
        </Carousel>
    )
}

function FoodPreferenceRow( { label, keys }: { label: string; keys: string[] | null | undefined } ) {

    if( !keys?.length ) return null;

    return (
        <div className="flex items-center gap-2 text-sm">
            <span className="font-medium">{label}</span>
            { keys.map( key => (
                <span key={key} className="flex items-center gap-1 rounded-full bg-white/80 border px-2 py-0.5">
                    <Image src={itemImage( "food", key )} alt="" width={20} height={20}/>
                    { FOOD_BY_KEY.get( key )?.name ?? key }
                </span>
            ) ) }
        </div>
    )

}

export default CharacterPickCarousel
