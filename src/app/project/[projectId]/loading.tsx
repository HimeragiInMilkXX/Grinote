import PageShell from "@/components/layout/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

/** Shown inside the project shell (navigation and assistant stay) while the next page loads. */
const ProjectPageLoading = () => (
    <PageShell size="lg">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner/> 読み込み中…
        </div>
        <Skeleton className="h-8 w-56"/>
        <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-48 rounded-2xl"/>
            <Skeleton className="h-48 rounded-2xl"/>
        </div>
        <Skeleton className="h-32 rounded-2xl"/>
        <Skeleton className="h-24 rounded-2xl"/>
    </PageShell>
);

export default ProjectPageLoading;
