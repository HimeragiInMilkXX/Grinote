import { Spinner } from "@/components/ui/spinner";

const LoadingPage = () => (
    <div className="flex h-dvh w-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <Spinner className="size-6"/>
        読み込み中…
    </div>
);

export default LoadingPage
