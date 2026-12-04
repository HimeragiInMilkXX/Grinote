import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

const CalendarLoading = () => (
    <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner/> 読み込み中…</div>
        <Skeleton className="h-8 w-64"/>
        <div className="grid grid-cols-7 gap-2">
            { Array.from( { length: 7 }, ( _, i ) => <Skeleton key={i} className="h-40 rounded-xl"/> ) }
        </div>
        <Skeleton className="h-40 rounded-2xl"/>
    </div>
);

export default CalendarLoading;
