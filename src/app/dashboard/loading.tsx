import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

const DashboardLoading = () => (
    <div className="flex w-full max-w-2xl flex-col gap-3 px-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner/> 読み込み中…</div>
        { [ 0, 1, 2 ].map( i => <Skeleton key={i} className="h-24 rounded-2xl"/> ) }
    </div>
);

export default DashboardLoading;
