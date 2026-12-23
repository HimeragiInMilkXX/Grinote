import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

const CalendarLoading = () => (
    <div className="flex min-h-0 flex-1 flex-col gap-[clamp(0.5rem,1.4vh,1.25rem)]">
        <div className="flex items-center gap-3 text-[clamp(2rem,3.33vw,4rem)] leading-normal font-semibold text-white/40"><Spinner className="size-6"/> カレンダー</div>
        <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-[repeat(5,minmax(6.5rem,1fr))] gap-[clamp(0.375rem,0.67vw,0.8rem)]">
            { Array.from( { length: 35 }, ( _, i ) => <Skeleton key={i} className="rounded-none bg-field/30"/> ) }
        </div>
    </div>
);

export default CalendarLoading;
