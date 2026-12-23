import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

const DashboardLoading = () => (
    <div className="flex w-[max(17rem,22vw)] flex-col gap-[clamp(0.75rem,1.04vw,1.25rem)]">
        <div className="flex items-center gap-3 text-[clamp(1.5rem,1.875vw,2.25rem)] leading-normal font-semibold text-white/40"><Spinner/> プロジェクト</div>
        { [ 0, 1, 2, 3 ].map( i => <Skeleton key={i} className="h-[clamp(7rem,8.5vw,10.2rem)] w-[91%] rounded-none bg-field/30"/> ) }
    </div>
);

export default DashboardLoading;
